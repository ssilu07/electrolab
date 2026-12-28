import React, { useState, useRef } from 'react';
import { CircuitPhoto } from './CircuitPhoto';
import { PRESET_CIRCUITS, CircuitPreset, canAccessPreset } from '../data/presets';
import { CircuitComponent, CircuitWire } from '../types/circuit';
import { circuitStorageService, SavedCircuitSlot } from '../services/circuitStorageService';
import { soundFX } from '../audio/SoundFX';
import { adService } from '../services/adService';
import { NativeAdCard } from './NativeAdCard';
import { billingService } from '../services/billingService';
import { gameProgressService } from '../services/gameProgressService';
import {
  X,
  BookOpen,
  ArrowRight,
  Sparkles,
  Crown,
  Film,
  Loader2,
  Save,
  FolderHeart,
  Trash2,
  Copy,
  Edit3,
  Check,
  Download,
  Upload,
} from 'lucide-react';

interface PresetsModalProps {
  onSelectPreset: (components: CircuitComponent[], wires: CircuitWire[], presetTitle?: string) => void;
  onClose: () => void;
  isPro?: boolean;
  hasLogicPack?: boolean;
  hasSensorsPack?: boolean;
  onOpenProModal?: (reason?: string) => void;
  currentComponents?: CircuitComponent[];
  currentWires?: CircuitWire[];
  initialTab?: 'presets' | 'my_circuits';
}

export const PresetsModal: React.FC<PresetsModalProps> = ({
  onSelectPreset,
  onClose,
  isPro = false,
  hasLogicPack,
  hasSensorsPack,
  onOpenProModal,
  currentComponents = [],
  currentWires = [],
  initialTab = 'presets',
}) => {
  const logicPackUnlocked = hasLogicPack ?? billingService.hasLogicPack();
  const sensorsPackUnlocked = hasSensorsPack ?? billingService.hasSensorsPack();
  const [activeTab, setActiveTab] = useState<'presets' | 'my_circuits'>(initialTab);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);

  // My Circuits state
  const [savedSlots, setSavedSlots] = useState<SavedCircuitSlot[]>(() => circuitStorageService.listCircuits());
  const [newCircuitName, setNewCircuitName] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [slotStatusMsg, setSlotStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const presetsScrollRef = useRef<HTMLDivElement | null>(null);

  const refreshSlots = () => {
    setSavedSlots(circuitStorageService.listCircuits());
  };

  const isPresetLocked = (preset: CircuitPreset): boolean => {
    if (!preset.isPro) return false;
    if (billingService.isLogicPreset(preset)) return !logicPackUnlocked;
    if (billingService.isSensorsPreset(preset)) return !sensorsPackUnlocked;
    return !canAccessPreset(preset);
  };

  const getPresetLockReason = (preset: CircuitPreset): string => {
    if (billingService.isLogicPreset(preset)) {
      return `Unlock "${preset.name}" with EITHER ElectroLab Pro OR the one-time Logic Gates & ICs Pack.`;
    }
    if (billingService.isSensorsPreset(preset)) {
      return `Unlock "${preset.name}" with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`;
    }
    return `Unlock "${preset.name}" with ElectroLab Pro.`;
  };

  const handleLoad = (preset: CircuitPreset) => {
    if (isPresetLocked(preset)) {
      soundFX.playClick();
      onOpenProModal?.(getPresetLockReason(preset));
      return;
    }
    soundFX.playConnect();
    onSelectPreset(preset.components, preset.wires, preset.name);
    adService.triggerNaturalBreakInterstitial('load_preset').catch(() => {});
    onClose();
  };

  const handleWatchAdUnlock = async (preset: CircuitPreset) => {
    if (unlockingId) return;
    soundFX.playClick();
    setRewardError(null);
    setUnlockingId(preset.id);
    try {
      const earned = await adService.showRewardVideo();
      if (earned) {
        soundFX.playConnect();
        onSelectPreset(preset.components, preset.wires, preset.name);
        onClose();
      } else {
        const reason = adService.getLastRewardFailureReason();
        if (reason === 'offline') {
          setRewardError('Connect to the internet to watch a short video.');
        } else if (reason === 'dismissed') {
          setRewardError('Watch the full video to unlock this preset.');
        } else {
          setRewardError('No video ad ready right now. Try again in a moment.');
        }
      }
    } finally {
      setUnlockingId(null);
    }
  };

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentComponents.length === 0) {
      setSlotStatusMsg({ type: 'error', text: 'Place at least one component before saving.' });
      return;
    }
    const maxSlots = gameProgressService.getMaxSaveSlots();
    if (savedSlots.length >= maxSlots) {
      soundFX.playClick(0.75);
      setSlotStatusMsg({
        type: 'error',
        text: `Save limit reached (${savedSlots.length}/${maxSlots}). Unlock "+5 Save Slots" in the Sparks Store!`,
      });
      return;
    }
    const saved = circuitStorageService.saveCircuit(newCircuitName, currentComponents, currentWires);
    setNewCircuitName('');
    refreshSlots();
    soundFX.playVictory();
    setSlotStatusMsg({ type: 'success', text: `Saved "${saved.name}" (${saved.components.length} parts).` });
  };

  const handleLoadSlot = (slot: SavedCircuitSlot) => {
    soundFX.playConnect();
    onSelectPreset(slot.components, slot.wires, slot.name);
    onClose();
  };

  const handleStartRename = (slot: SavedCircuitSlot) => {
    setEditingId(slot.id);
    setEditingName(slot.name);
  };

  const handleConfirmRename = (id: string) => {
    if (editingName.trim()) {
      circuitStorageService.renameCircuit(id, editingName);
      refreshSlots();
      soundFX.playClick(1.2);
    }
    setEditingId(null);
    setEditingName('');
  };

  const handleDuplicateSlot = (id: string) => {
    circuitStorageService.duplicateCircuit(id);
    refreshSlots();
    soundFX.playClick(1.15);
  };

  const handleDeleteSlot = (id: string) => {
    circuitStorageService.deleteCircuit(id);
    refreshSlots();
    soundFX.playDisconnect();
  };

  const handleExportSlot = (slot: SavedCircuitSlot) => {
    const json = circuitStorageService.exportCircuitJson(slot);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'circuit'}.electrolab.json`;
    a.click();
    URL.revokeObjectURL(url);
    soundFX.playClick(1.3);
    setSlotStatusMsg({ type: 'success', text: `Exported "${slot.name}" as JSON.` });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const baseName = file.name.replace(/\.(electrolab\.)?json$/i, '');
      const imported = circuitStorageService.importCircuitJson(text, baseName);
      refreshSlots();
      soundFX.playConnect();
      setSlotStatusMsg({ type: 'success', text: `Imported "${imported.name}" (${imported.components.length} parts).` });
    } catch (err) {
      setSlotStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-3 sm:p-4 animate-in fade-in">
      <div className="w-full max-w-2xl glass-modal rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col gap-3.5 font-sans text-slate-200 max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-cyan-400" />
            <h2 className="font-bold text-base text-white">Circuits Library &amp; My Saves</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition"
            aria-label="Close library"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 bg-slate-950/60 p-1 rounded-2xl border border-white/10">
          <button
            onClick={() => {
              soundFX.playClick();
              setActiveTab('presets');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'presets'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Presets &amp; Demos ({PRESET_CIRCUITS.length})</span>
          </button>
          <button
            onClick={() => {
              soundFX.playClick();
              setActiveTab('my_circuits');
            }}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'my_circuits'
                ? 'bg-emerald-400 text-slate-950 shadow-md shadow-emerald-400/25'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <FolderHeart className="w-3.5 h-3.5" />
            <span>My Circuits ({savedSlots.length}/{gameProgressService.getMaxSaveSlots()})</span>
          </button>
        </div>

        {activeTab === 'presets' ? (
          <>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-slate-400 flex-1 min-w-[200px]">
                Explore interactive, pre-wired benchmark circuits demonstrating analog voltage dividers, 555 timer oscillators, and digital logic gates in full 3D!
              </p>
              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                {logicPackUnlocked && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-black px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 shadow-sm">
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>LOGIC PACK</span>
                  </span>
                )}
                {sensorsPackUnlocked && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-black px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/50 shadow-sm">
                    <Check className="w-3 h-3 text-cyan-400" />
                    <span>SENSORS PACK</span>
                  </span>
                )}
              </div>
            </div>

            <div
              ref={presetsScrollRef}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[58vh] overflow-y-auto pr-1"
            >
              {PRESET_CIRCUITS.map((preset, index) => {
                const isLogicPackPreset = billingService.isLogicPreset(preset);
                const isSensorsPackPreset = billingService.isSensorsPreset(preset);
                const isPackPreset = isLogicPackPreset || isSensorsPackPreset;
                const isLocked = isPresetLocked(preset);
                const isPackUnlocked =
                  Boolean(preset.isPro) &&
                  ((isLogicPackPreset && logicPackUnlocked) ||
                    (isSensorsPackPreset && sensorsPackUnlocked));
                return (
                  <React.Fragment key={preset.id}>
                  <div
                    className={`glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all duration-200 group ${
                      isLocked
                        ? 'border-amber-500/30 hover:border-amber-400/70 bg-gradient-to-b from-slate-900/80 to-amber-950/20'
                        : isPackUnlocked
                        ? 'border-emerald-500/30 hover:border-emerald-400/70'
                        : 'hover:glass-panel-glow'
                    }`}
                  >
                    <div className="flex flex-col gap-1.5">
                      <CircuitPhoto id={`preset-${preset.id}`} components={preset.components} wires={preset.wires} alt={preset.name} />
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950/80 text-cyan-400 border border-cyan-800/60">
                            {preset.category}
                          </span>
                          {isLocked ? (
                            <span
                              className={`text-[9px] font-mono px-2 py-0.5 rounded-full border font-bold flex items-center gap-1 ${
                                isPackPreset
                                  ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40'
                                  : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              }`}
                            >
                              <Crown
                                className={`w-2.5 h-2.5 ${
                                  isPackPreset ? 'text-cyan-300' : 'text-amber-400'
                                }`}
                              />
                              <span>
                                {isSensorsPackPreset
                                  ? 'PRO / SENSORS PACK'
                                  : isLogicPackPreset
                                  ? 'PRO / LOGIC PACK'
                                  : 'PRO'}
                              </span>
                            </span>
                          ) : isPackUnlocked ? (
                            <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 font-black flex items-center gap-1">
                              <Check className="w-2.5 h-2.5 text-emerald-400" />
                              <span>UNLOCKED</span>
                            </span>
                          ) : null}
                        </div>
                        <Sparkles
                          className={`w-3.5 h-3.5 transition ${
                            isLocked
                              ? 'text-amber-400/80'
                              : isPackUnlocked
                              ? 'text-emerald-400/80'
                              : 'text-slate-600 group-hover:text-cyan-400'
                          }`}
                        />
                      </div>
                      <h4
                        className={`font-bold text-sm transition ${
                          isLocked ? 'text-amber-200 group-hover:text-amber-300' : 'text-slate-100 group-hover:text-cyan-300'
                        }`}
                      >
                        {preset.name}
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">{preset.description}</p>
                      {preset.formula && (
                        <div className="mt-0.5 px-2 py-1 rounded-lg bg-slate-950/80 border border-cyan-500/25 text-[10px] font-mono text-cyan-300">
                          {preset.formula}
                        </div>
                      )}
                    </div>

                    {isLocked ? (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleWatchAdUnlock(preset)}
                          disabled={unlockingId !== null}
                          className="flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-60 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                        >
                          {unlockingId === preset.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Film className="w-3.5 h-3.5" />
                          )}
                          <span>{unlockingId === preset.id ? 'Loading...' : 'Watch Ad'}</span>
                        </button>
                        <button
                          onClick={() => handleLoad(preset)}
                          className={`py-2 px-2.5 rounded-xl border font-black text-xs flex items-center justify-center gap-1 active:scale-95 transition ${
                            isLogicPackPreset
                              ? 'bg-gradient-to-r from-cyan-500/20 to-amber-500/20 text-cyan-200 border-cyan-400/50 hover:bg-cyan-500/30'
                              : 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                          }`}
                          title={
                            isLogicPackPreset
                              ? 'Unlock with ElectroLab Pro or Logic Gates & ICs Pack'
                              : 'Unlock all presets permanently with Pro'
                          }
                        >
                          <Crown className={`w-3.5 h-3.5 ${isLogicPackPreset ? 'text-cyan-300' : 'text-amber-400'}`} />
                          <span>{isLogicPackPreset ? 'Unlock' : 'PRO'}</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleLoad(preset)}
                        className="w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition glass-button group-hover:bg-cyan-500 group-hover:text-slate-950 group-hover:font-extrabold text-slate-200"
                      >
                        <span>Load Circuit</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {index === 3 && PRESET_CIRCUITS.length >= 4 && (
                    <NativeAdCard
                      feedId="presets-modal"
                      slotKey="presets_slot_1"
                      layoutKey={activeTab}
                      scrollContainerRef={presetsScrollRef}
                    />
                  )}
                  </React.Fragment>
                );
              })}
            </div>

            {rewardError && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium text-center">
                {rewardError}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-3 min-h-0">
            {/* Save Current Circuit Form */}
            <form onSubmit={handleSaveCurrent} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCircuitName}
                onChange={(e) => setNewCircuitName(e.target.value)}
                placeholder={`Name current circuit (${currentComponents.length} parts, ${currentWires.length} wires)...`}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950/80 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Slot</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
                  title="Import circuit JSON file"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Import</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
            </form>

            {slotStatusMsg && (
              <div
                className={`px-3 py-1.5 rounded-xl text-xs font-medium text-center border ${
                  slotStatusMsg.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                }`}
              >
                {slotStatusMsg.text}
              </div>
            )}

            {/* Saved Slots List */}
            <div className="flex flex-col gap-2.5 max-h-[50vh] overflow-y-auto pr-1">
              {savedSlots.length === 0 ? (
                <div className="glass-panel rounded-2xl p-6 text-center flex flex-col items-center gap-2">
                  <FolderHeart className="w-8 h-8 text-slate-600" />
                  <p className="text-xs text-slate-300 font-semibold">No saved circuits yet</p>
                  <p className="text-[11px] text-slate-500">
                    Give your current breadboard a name above to save it locally, or import an ElectroLab JSON file.
                  </p>
                </div>
              ) : (
                savedSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="glass-panel rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-white/10 hover:border-emerald-400/40 transition"
                  >
                    <div className="min-w-0 flex-1">
                      {editingId === slot.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleConfirmRename(slot.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-cyan-400 text-xs text-white focus:outline-none"
                          />
                          <button
                            onClick={() => handleConfirmRename(slot.id)}
                            className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                            title="Confirm rename"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <h4 className="font-bold text-sm text-white truncate">{slot.name}</h4>
                          <button
                            onClick={() => handleStartRename(slot)}
                            className="p-1 text-slate-500 hover:text-cyan-300 transition"
                            title="Rename circuit"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] font-mono text-slate-400">
                        <span className="px-1.5 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-800/50">
                          {slot.components.length} parts
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 border border-white/10">
                          {slot.wires.length} wires
                        </span>
                        <span>{new Date(slot.updatedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleLoadSlot(slot)}
                        className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs flex items-center gap-1 active:scale-95 transition"
                      >
                        <span>Load</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDuplicateSlot(slot.id)}
                        className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition"
                        title="Duplicate slot"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleExportSlot(slot)}
                        className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-sky-300 hover:text-sky-200 border border-white/10 transition"
                        title="Export JSON"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteSlot(slot.id)}
                        className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-white/10 transition"
                        title="Delete slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
