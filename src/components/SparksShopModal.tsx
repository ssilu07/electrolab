import React, { useState, useEffect } from 'react';
import {
  gameProgressService,
  SHOP_ITEMS,
  ShopItem,
  ShopItemCategory,
  GameProgressState,
} from '../services/gameProgressService';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import { X, Zap, Check, Sparkles, Cable, Grid, Lightbulb } from 'lucide-react';

interface SparksShopModalProps {
  onClose: () => void;
  onToast?: (type: 'info' | 'success' | 'warning' | 'danger', title: string, msg: string) => void;
}

export const SparksShopModal: React.FC<SparksShopModalProps> = ({ onClose, onToast }) => {
  const [progress, setProgress] = useState<GameProgressState>(() => gameProgressService.getState());
  const [activeCategory, setActiveCategory] = useState<'all' | ShopItemCategory>('all');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    return gameProgressService.subscribe((next) => setProgress(next));
  }, []);

  const handleAction = (item: ShopItem) => {
    const unlocked = progress.unlockedShopItems.includes(item.id);
    if (unlocked) {
      if (item.category === 'perk') return;
      gameProgressService.equipShopItem(item.id);
      soundFX.playClick(1.25);
      NativeBridge.haptic('light');
      setStatusMsg({ type: 'success', text: `Equipped "${item.name}"!` });
      return;
    }

    const res = gameProgressService.purchaseShopItem(item.id);
    if (res.ok) {
      soundFX.playVictory();
      NativeBridge.haptic('success');
      setStatusMsg({ type: 'success', text: `Unlocked & equipped "${item.name}"!` });
      onToast?.('success', 'Sparks Store Unlock!', `Unlocked ${item.name}.`);
    } else {
      soundFX.playClick(0.7);
      NativeBridge.haptic('warning');
      setStatusMsg({ type: 'error', text: res.reason || 'Not enough Sparks.' });
    }
  };

  const filteredItems =
    activeCategory === 'all' ? SHOP_ITEMS : SHOP_ITEMS.filter((i) => i.category === activeCategory);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4 animate-in fade-in">
      <div className="w-full max-w-2xl glass-modal rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col gap-4 font-sans text-slate-200 max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
            </div>
            <div>
              <h2 className="font-bold text-base text-white">Sparks Store</h2>
              <p className="text-[11px] text-slate-400">Customize wires, PCB grids &amp; unlock lab perks</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="font-display font-bold text-sm text-amber-300">{progress.sparks}</span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition"
              aria-label="Close Sparks Store"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'all', label: 'All Items', icon: Sparkles },
            { id: 'wire', label: 'Wire Styles', icon: Cable },
            { id: 'board', label: 'Board Grids', icon: Grid },
            { id: 'perk', label: 'Lab Perks', icon: Lightbulb },
          ].map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  soundFX.playClick();
                  setActiveCategory(cat.id as 'all' | ShopItemCategory);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/25'
                    : 'bg-slate-900/80 text-slate-300 border border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div
            className={`px-3 py-1.5 rounded-xl text-xs font-medium text-center border ${
              statusMsg.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Shop Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1 max-h-[56vh]">
          {filteredItems.map((item) => {
            const isUnlocked = progress.unlockedShopItems.includes(item.id);
            const isEquipped =
              (item.category === 'wire' && progress.equippedWireStyle === item.id) ||
              (item.category === 'board' && progress.equippedBoardStyle === item.id) ||
              (item.category === 'perk' && isUnlocked);
            const canAfford = progress.sparks >= item.cost;

            return (
              <div
                key={item.id}
                className={`glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3 border transition ${
                  isEquipped
                    ? 'border-emerald-400/50 bg-emerald-950/15'
                    : 'border-white/10 hover:border-amber-400/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-10 h-10 rounded-xl shrink-0 border border-white/20 shadow-inner flex items-center justify-center"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${item.accentColor}, ${item.previewColor})`,
                    }}
                  >
                    {item.category === 'wire' && <Cable className="w-4 h-4 text-white drop-shadow" />}
                    {item.category === 'board' && <Grid className="w-4 h-4 text-white drop-shadow" />}
                    {item.category === 'perk' && <Lightbulb className="w-4 h-4 text-white drop-shadow" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="font-bold text-sm text-white truncate">{item.name}</h4>
                      {isEquipped && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold shrink-0">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{item.description}</p>
                  </div>
                </div>

                <button
                  onClick={() => handleAction(item)}
                  disabled={isEquipped || (!isUnlocked && !canAfford)}
                  className={`w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                    isEquipped
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default'
                      : isUnlocked
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 active:scale-95'
                      : canAfford
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 active:scale-95 shadow-md'
                      : 'bg-slate-800/80 text-slate-500 border border-white/5 cursor-not-allowed'
                  }`}
                >
                  {isEquipped ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{item.category === 'perk' ? 'Unlocked' : 'Equipped'}</span>
                    </>
                  ) : isUnlocked ? (
                    <span>Equip Style</span>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Unlock for {item.cost} Sparks</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
