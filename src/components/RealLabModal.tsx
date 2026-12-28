import React, { useState, useEffect, useRef } from 'react';
import {
  REAL_EXPERIMENTS,
  RealExperiment,
  RealExperimentCategory,
  getLocalizedExperiment,
  canAccessRealExperiment,
  getExperimentBuildGuide,
} from '../data/realExperiments';
import { billingService, SENSORS_PACK_ID } from '../services/billingService';
import { soundFX } from '../audio/SoundFX';
import { adService } from '../services/adService';
import { CircuitPhoto } from './CircuitPhoto';
import { NativeAdCard } from './NativeAdCard';
import { NativeBridge } from '../utils/nativeBridge';
import { useI18n } from '../services/i18nService';
import confetti from 'canvas-confetti';
import {
  Flame,
  Home,
  Sparkles,
  ShieldAlert,
  Smartphone,
  Layers,
  X,
  Play,
  Rotate3d,
  Search,
  Tag,
  Crown,
  Lock,
  Film,
  Loader2,
  Wrench,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Package,
  ArrowLeft,
  ClipboardList,
} from 'lucide-react';

interface RealLabModalProps {
  onSelectExperiment: (experiment: RealExperiment, mode?: 'workbench' | '3d') => void;
  onClose: () => void;
  isPro?: boolean;
  hasSensorsPack?: boolean;
  onOpenProModal?: (reason?: string) => void;
}

const CHECKLIST_STORAGE_PREFIX = 'electrolab_build_checklist_';

function loadChecklist(expId: string): number[] {
  try {
    const raw = localStorage.getItem(`${CHECKLIST_STORAGE_PREFIX}${expId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((v): v is number => typeof v === 'number');
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveChecklist(expId: string, doneIndices: number[]) {
  try {
    localStorage.setItem(`${CHECKLIST_STORAGE_PREFIX}${expId}`, JSON.stringify(doneIndices));
  } catch {
    // ignore storage errors
  }
}

export const RealLabModal: React.FC<RealLabModalProps> = ({
  onSelectExperiment,
  onClose,
  isPro: _isProProp = false,
  hasSensorsPack: hasSensorsPackProp,
  onOpenProModal,
}) => {
  const { lang, t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<RealExperimentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);
  const [guideExp, setGuideExp] = useState<RealExperiment | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  // Reactive entitlement tick — updates immediately when Pro or Power & Sensors Pack is bought
  const [, setEntitlementTick] = useState(0);

  useEffect(() => {
    return billingService.onEntitlementChange(() => {
      setEntitlementTick((n) => n + 1);
    });
  }, []);

  const hasSensors = hasSensorsPackProp ?? billingService.hasSensorsPack();

  const categoryTabs: { id: RealExperimentCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'all', label: t.catAll, icon: Layers },
    { id: 'home', label: t.catHome, icon: Home },
    { id: 'festive', label: t.catFestive, icon: Sparkles },
    { id: 'security', label: t.catSecurity, icon: ShieldAlert },
    { id: 'gadgets', label: t.catGadgets, icon: Smartphone },
  ];

  const filteredExperiments = REAL_EXPERIMENTS.filter((exp) => {
    const matchesCategory = activeCategory === 'all' || exp.category === activeCategory;
    const matchesSearch =
      searchQuery.trim() === '' ||
      exp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.nameHi.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.viralHook.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.componentsList.some((c) => c.toLowerCase().includes(searchQuery.toLowerCase())) ||
      exp.componentsListHi.some((c) => c.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const openUnlockModal = (exp: RealExperiment, preferPack: boolean) => {
    soundFX.playClick();
    NativeBridge.haptic('warning');
    const isSensors = exp.packId === SENSORS_PACK_ID;
    const isLogic = exp.packId === 'electrolab_pack_logic';
    const reason = isSensors
      ? preferPack
        ? `Unlock "${exp.name}" + all Relay, LDR, Transistor & 3 bonus DIY builds with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`
        : `Unlock "${exp.name}" with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`
      : isLogic
      ? `Unlock "${exp.name}" with EITHER ElectroLab Pro OR the one-time Logic Gates & ICs Pack.`
      : `Unlock "${exp.name}" with ElectroLab Pro.`;
    onOpenProModal?.(reason);
  };

  const handleLaunch = (exp: RealExperiment, mode: 'workbench' | '3d' = 'workbench') => {
    if (!canAccessRealExperiment(exp)) {
      openUnlockModal(exp, exp.packId === SENSORS_PACK_ID);
      return;
    }
    soundFX.playConnect();
    NativeBridge.haptic('medium');
    onSelectExperiment(exp, mode);
    adService.triggerNaturalBreakInterstitial('load_real_experiment').catch(() => {});
    onClose();
  };

  const handleOpenGuide = (exp: RealExperiment) => {
    if (!canAccessRealExperiment(exp)) {
      openUnlockModal(exp, exp.packId === SENSORS_PACK_ID);
      return;
    }
    soundFX.playClick(1.2);
    NativeBridge.haptic('light');
    setCheckedSteps(loadChecklist(exp.id));
    setGuideExp(exp);
  };

  const handleToggleChecklistStep = (expId: string, stepIdx: number, totalSteps: number) => {
    soundFX.playClick(1.3);
    NativeBridge.haptic('light');
    setCheckedSteps((prev) => {
      const next = prev.includes(stepIdx)
        ? prev.filter((i) => i !== stepIdx)
        : [...prev, stepIdx];
      saveChecklist(expId, next);
      if (next.length === totalSteps && !prev.includes(stepIdx)) {
        soundFX.playVictory();
        NativeBridge.haptic('success');
        try {
          confetti({
            particleCount: 45,
            spread: 60,
            origin: { y: 0.65 },
            colors: ['#10b981', '#06b6d4', '#f59e0b'],
          });
        } catch {
          // ignore confetti errors
        }
      }
      return next;
    });
  };

  const handleWatchAdUnlock = async (exp: RealExperiment) => {
    if (unlockingId) return;
    soundFX.playClick();
    setRewardError(null);
    setUnlockingId(exp.id);
    try {
      const earned = await adService.showRewardVideo();
      if (earned) {
        soundFX.playConnect();
        NativeBridge.haptic('medium');
        onSelectExperiment(exp, 'workbench');
        onClose();
      } else {
        const reason = adService.getLastRewardFailureReason();
        if (reason === 'offline') {
          setRewardError('Connect to the internet to watch a short video.');
        } else if (reason === 'dismissed') {
          setRewardError('Watch the full video to unlock this experiment.');
        } else {
          setRewardError('No video ad ready right now. Try again in a moment.');
        }
      }
    } finally {
      setUnlockingId(null);
    }
  };

  // Dedicated Real-World Shopping & Build Guide View for an unlocked experiment
  if (guideExp) {
    const loc = getLocalizedExperiment(guideExp, lang);
    const guide = getExperimentBuildGuide(guideExp, lang);
    const completedCount = checkedSteps.length;
    const totalSteps = guide.steps.length;
    const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-2.5 sm:p-5 animate-in fade-in select-none">
        <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden glass-modal rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_30px_rgba(6,182,212,0.22)] border-t border-cyan-400/40 border-x border-cyan-500/20 border-b border-black/90 flex flex-col gap-3 sm:gap-4 font-sans text-slate-200">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => {
                  soundFX.playClick();
                  setGuideExp(null);
                }}
                className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white transition shrink-0"
                title="Back to experiments"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                  <Wrench className="w-3 h-3" />
                  <span>Real-World Shopping &amp; Build Guide</span>
                </span>
                <h2 className="font-extrabold text-sm sm:text-lg text-white truncate">{loc.title}</h2>
              </div>
            </div>
            <button
              onClick={() => {
                soundFX.playClick();
                onClose();
              }}
              className="p-2 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition shrink-0"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="overflow-y-auto pr-1 flex-1 space-y-4 scrollbar-thin scrollbar-thumb-cyan-500/30">
            <CircuitPhoto id={guideExp.id} components={guideExp.components} wires={guideExp.wires} alt={loc.name} />
            {/* Safety Warning */}
            <div
              className={`rounded-2xl p-3.5 border flex items-start gap-2.5 ${
                guide.hasMainsWarning
                  ? 'bg-rose-950/45 border-rose-500/50 text-rose-100'
                  : 'bg-amber-950/35 border-amber-500/40 text-amber-100'
              }`}
            >
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  guide.hasMainsWarning ? 'text-rose-400' : 'text-amber-400'
                }`}
              />
              <div className="space-y-0.5">
                <div className="text-[11px] font-black uppercase tracking-wider">
                  {guide.hasMainsWarning
                    ? 'AC Mains & Low-Voltage Isolation Warning'
                    : 'Benchtop Safety Warning'}
                </div>
                <p className="text-xs leading-relaxed opacity-95">{guide.safety}</p>
              </div>
            </div>

            {/* Real-Life Parts Shopping List */}
            <div className="rounded-2xl bg-slate-900/75 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                  <ClipboardList className="w-4 h-4 text-cyan-400" />
                  <span>Exact Real-Life Parts List</span>
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                  Est. Cost: {loc.cost}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {guide.parts.map((part, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-slate-950/80 border border-white/10 p-2.5 flex items-start gap-2.5"
                  >
                    <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 font-mono text-[10px] font-black shrink-0">
                      {part.qty}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white leading-tight">{part.name}</div>
                      <div className="text-[10px] font-mono text-amber-300/90 mt-0.5">{part.spec}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{part.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Step-by-Step Breadboard Assembly Checklist */}
            <div className="rounded-2xl bg-slate-900/75 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Breadboard Assembly Checklist</span>
                </h3>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                    progressPct === 100
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-slate-800 text-slate-300 border-white/10'
                  }`}
                >
                  {completedCount}/{totalSteps} Done ({progressPct}%)
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden border border-white/5">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="space-y-2">
                {guide.steps.map((step, idx) => {
                  const isDone = checkedSteps.includes(idx);
                  return (
                    <button
                      key={idx}
                      onClick={() => handleToggleChecklistStep(guideExp.id, idx, totalSteps)}
                      className={`w-full text-left p-2.5 rounded-xl border flex items-start gap-2.5 transition active:scale-[0.99] ${
                        isDone
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                          : 'bg-slate-950/75 hover:bg-slate-900 border-white/10 text-slate-200'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <span className={`text-xs leading-relaxed ${isDone ? 'line-through opacity-80' : ''}`}>
                        <span className="font-mono text-[10px] font-bold text-cyan-400 mr-1.5">
                          Step {idx + 1}:
                        </span>
                        {step}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer Launch Actions */}
          <div className="pt-2.5 border-t border-white/10 flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleLaunch(guideExp, 'workbench')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-95 transition"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{t.runSimulation}</span>
            </button>
            <button
              onClick={() => handleLaunch(guideExp, '3d')}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Rotate3d className="w-3.5 h-3.5" />
              <span>{t.viewIn3D}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-2.5 sm:p-5 animate-in fade-in select-none">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-hidden glass-modal rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_30px_rgba(245,158,11,0.2)] border-t border-amber-400/40 border-x border-amber-500/20 border-b border-black/90 flex flex-col gap-3 sm:gap-4 font-sans text-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-white/10 shrink-0 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-red-600 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/30 shrink-0">
              <Flame className="w-5 h-5 fill-current" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="font-extrabold text-sm sm:text-xl text-white tracking-wide flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="truncate">{t.realLabTitle}</span>
                  <span className="text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950 font-black tracking-wider uppercase shrink-0">
                    {t.realLabBadge}
                  </span>
                  {hasSensors && (
                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 font-mono font-bold uppercase shrink-0 flex items-center gap-1">
                      <Package className="w-2.5 h-2.5" />
                      <span>Sensors Unlocked</span>
                    </span>
                  )}
                </h2>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block truncate">
                {t.realLabSubtitle}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              soundFX.playClick();
              onClose();
            }}
            className="p-2 hover:bg-white/10 rounded-xl text-slate-400 hover:text-white transition shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters & Search Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-2.5 shrink-0 min-w-0">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none min-w-0 w-full sm:w-auto">
            {categoryTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    soundFX.playClick(1.2);
                    NativeBridge.haptic('light');
                    setActiveCategory(tab.id);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition duration-200 shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md shadow-amber-500/30 ring-1 ring-amber-300'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={t.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900/90 border border-white/10 focus:border-amber-400/60 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none transition"
            />
          </div>
        </div>

        {/* Experiments Grid */}
        <div
          ref={listScrollRef}
          className="grid grid-cols-1 md:grid-cols-2 gap-3.5 overflow-y-auto pr-1 flex-1 max-h-[60vh] scrollbar-thin scrollbar-thumb-amber-500/30"
        >
          {filteredExperiments.length === 0 ? (
            <div className="col-span-full py-12 text-center text-slate-400 text-xs">
              {t.noExperimentsFound}
            </div>
          ) : (
            filteredExperiments.map((exp, index) => {
              const loc = getLocalizedExperiment(exp, lang);
              const isLocked = !canAccessRealExperiment(exp);
              const isSensorsPackItem = exp.packId === SENSORS_PACK_ID;

              return (
                <React.Fragment key={exp.id}>
                <div
                  className={`border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all duration-200 shadow-lg group ${
                    isLocked
                      ? isSensorsPackItem
                        ? 'bg-gradient-to-b from-slate-900/90 to-cyan-950/25 border-cyan-500/40 hover:border-cyan-400'
                        : 'bg-gradient-to-b from-slate-900/90 to-amber-950/20 border-amber-500/40 hover:border-amber-400'
                      : 'bg-slate-900/70 hover:bg-slate-900/90 border-white/10 hover:border-amber-400/50 hover:shadow-amber-500/10'
                  }`}
                >
                  <div className="space-y-2">
                    <CircuitPhoto
                      id={exp.id}
                      components={exp.components}
                      wires={exp.wires}
                      alt={loc.name}
                      className="-mx-2 -mt-2"
                    />
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                          <Tag className="w-2.5 h-2.5" />
                          <span>{loc.badge}</span>
                        </span>
                        {exp.isBonus && (
                          <span className="text-[9px] font-mono font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 uppercase">
                            BONUS DIY
                          </span>
                        )}
                        {isLocked && (
                          <span
                            className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm ${
                              isSensorsPackItem
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                                : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-amber-500/30'
                            }`}
                          >
                            {isSensorsPackItem ? (
                              <>
                                <Package className="w-2.5 h-2.5" />
                                <span>SENSORS / PRO</span>
                              </>
                            ) : (
                              <>
                                <Crown className="w-2.5 h-2.5 fill-slate-950" />
                                <span>PRO</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                        {t.diyCost}: {loc.cost}
                      </span>
                    </div>

                    {/* Title & Subtitle */}
                    <div>
                      <h3 className="font-extrabold text-sm sm:text-base text-white group-hover:text-amber-300 transition leading-snug flex items-center gap-1.5">
                        <span>{loc.title}</span>
                        {isLocked && <Lock className={`w-3.5 h-3.5 shrink-0 ${isSensorsPackItem ? 'text-cyan-400' : 'text-amber-400'}`} />}
                      </h3>
                      <span className="text-[11px] font-mono text-slate-400 block mt-0.5">
                        {lang === 'hi' ? exp.name : `${exp.difficulty} Level • ${exp.componentsList.length} Parts`}
                      </span>
                    </div>

                    {/* Key Highlight Quote Box */}
                    <div className="p-2 rounded-xl bg-amber-950/20 border border-amber-500/20 text-[11px] text-amber-200 italic flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>&ldquo;{loc.hook}&rdquo;</span>
                    </div>

                    {/* Description */}
                    <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                      {loc.desc}
                    </p>

                    {/* Components Required */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {loc.components.slice(0, 4).map((comp, idx) => (
                        <span
                          key={idx}
                          className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-white/5"
                        >
                          {comp}
                        </span>
                      ))}
                      {loc.components.length > 4 && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400">
                          +{loc.components.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                    {isLocked ? (
                      <>
                        <button
                          onClick={() => handleWatchAdUnlock(exp)}
                          disabled={unlockingId !== null}
                          className="py-2 px-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-60 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1 shadow-lg shadow-emerald-500/20 active:scale-95 transition"
                        >
                          {unlockingId === exp.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Film className="w-3.5 h-3.5" />
                          )}
                          <span>{unlockingId === exp.id ? 'Loading...' : 'Watch Ad'}</span>
                        </button>
                        {isSensorsPackItem && (
                          <button
                            onClick={() => openUnlockModal(exp, true)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/50 font-black text-[11px] flex items-center justify-center gap-1 active:scale-95 transition"
                            title="One-time Power & Sensors Pack"
                          >
                            <Package className="w-3.5 h-3.5 text-cyan-300" />
                            <span>Sensors Pack</span>
                          </button>
                        )}
                        <button
                          onClick={() => openUnlockModal(exp, false)}
                          className={`${isSensorsPackItem ? '' : 'flex-1'} py-2 px-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-black text-[11px] flex items-center justify-center gap-1 active:scale-95 transition`}
                          title="Unlock all experiments permanently with ElectroLab Pro"
                        >
                          <Crown className="w-3.5 h-3.5 text-amber-400" />
                          <span>Pro</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleLaunch(exp, 'workbench')}
                          className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 active:scale-95 transition"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{t.runSimulation}</span>
                        </button>

                        <button
                          onClick={() => handleOpenGuide(exp)}
                          className="py-2 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 hover:text-emerald-200 font-bold text-xs flex items-center justify-center gap-1 border border-emerald-500/35 hover:border-emerald-400 transition active:scale-95"
                          title="Open Real-World Shopping & Build Guide"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Build Guide</span>
                        </button>

                        <button
                          onClick={() => handleLaunch(exp, '3d')}
                          className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 hover:text-white font-bold text-xs flex items-center justify-center gap-1 border border-cyan-500/30 hover:border-cyan-400 transition"
                          title="Open in Interactive 3D Lab Workbench"
                        >
                          <Rotate3d className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{t.viewIn3D}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {index === 3 && filteredExperiments.length >= 4 && (
                  <NativeAdCard
                    feedId="real-lab-modal"
                    slotKey="real_lab_slot_1"
                    layoutKey={`${activeCategory}:${searchQuery}:${filteredExperiments.length}`}
                    scrollContainerRef={listScrollRef}
                  />
                )}
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer */}
        {rewardError && (
          <div className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium text-center shrink-0">
            {rewardError}
          </div>
        )}
        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400 font-mono shrink-0">
          <span>{filteredExperiments.length} {t.experimentsReady}</span>
          <span className="text-amber-400">{t.viralTagline}</span>
        </div>
      </div>
    </div>
  );
};
