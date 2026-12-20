import React, { useState, useEffect } from 'react';
import {
  gameProgressService,
  getBoardThemeConfig,
  SHOP_ITEMS,
  ShopItem,
  ShopItemCategory,
  GameProgressState,
  BASE_SAVE_SLOTS,
} from '../services/gameProgressService';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import {
  X,
  Zap,
  Check,
  Sparkles,
  Cable,
  Grid,
  Lightbulb,
  Shield,
  Layers,
  Plus,
  ShoppingBag,
  ArrowRight,
} from 'lucide-react';

interface SparksShopModalProps {
  onClose: () => void;
  onToast?: (type: 'info' | 'success' | 'warning' | 'danger', title: string, msg: string) => void;
  onOpenSparksPacks?: () => void;
}

const formatShieldRemaining = (untilMs: number): string => {
  const diff = Math.max(0, untilMs - Date.now());
  if (diff <= 0) return 'Inactive';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
};

const WirePreviewSwatch: React.FC<{ item: ShopItem }> = ({ item }) => {
  const gradId = `wire_grad_${item.id}`;
  const isRainbow = item.id === 'wire_rgb_flow';
  const isPlasma = item.id === 'wire_plasma_pulse';
  const isBraided = item.id === 'wire_braided_copper';

  return (
    <div className="relative w-full h-11 rounded-xl bg-slate-950/90 border border-white/10 overflow-hidden flex items-center justify-center">
      {/* Subtle dark PCB backing dots */}
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.45) 1px, transparent 1px)',
          backgroundSize: '10px 10px',
        }}
      />
      <svg viewBox="0 0 220 44" className="w-full h-full relative z-10" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            {isRainbow ? (
              <>
                <stop offset="0%" stopColor="#22d3ee" />
                <stop offset="28%" stopColor="#a855f7" />
                <stop offset="56%" stopColor="#f43f5e" />
                <stop offset="80%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#22c55e" />
              </>
            ) : isPlasma ? (
              <>
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="50%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#f472b6" />
              </>
            ) : isBraided ? (
              <>
                <stop offset="0%" stopColor="#9a3412" />
                <stop offset="40%" stopColor="#fb923c" />
                <stop offset="70%" stopColor="#fda4af" />
                <stop offset="100%" stopColor="#b45309" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor={item.accentColor} />
                <stop offset="50%" stopColor={item.previewColor} />
                <stop offset="100%" stopColor={item.accentColor} />
              </>
            )}
          </linearGradient>
        </defs>
        {/* Outer glow */}
        <path
          d="M 16 28 Q 110 4 204 28"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="9"
          strokeLinecap="round"
          opacity="0.32"
        />
        {/* Core wire */}
        <path
          d="M 16 28 Q 110 4 204 28"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Braided copper weave dashes */}
        {isBraided && (
          <path
            d="M 16 28 Q 110 4 204 28"
            fill="none"
            stroke="#ffedd5"
            strokeWidth="2"
            strokeDasharray="4 5"
            strokeLinecap="round"
            opacity="0.72"
          />
        )}
        {/* White specular filament */}
        {!isBraided && (
          <path
            d="M 16 27 Q 110 3 204 27"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.65"
          />
        )}
        {/* Jumper banana pins */}
        <circle cx="16" cy="28" r="4" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
        <circle cx="204" cy="28" r="4" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" />
      </svg>
    </div>
  );
};

const BoardPreviewSwatch: React.FC<{ item: ShopItem }> = ({ item }) => {
  const theme = getBoardThemeConfig(item.id);
  const isWhite = item.id === 'board_diamond_white';

  return (
    <div
      className="relative w-full h-11 rounded-xl overflow-hidden border"
      style={{
        backgroundColor: theme.canvasBg,
        borderColor: isWhite ? 'rgba(100,116,139,0.55)' : 'rgba(255,255,255,0.14)',
      }}
    >
      {/* Power rails */}
      <div
        className="absolute left-0 right-0 top-2 h-[1.5px]"
        style={{ backgroundColor: theme.railPos }}
      />
      <div
        className="absolute left-0 right-0 bottom-2 h-[1.5px]"
        style={{ backgroundColor: theme.railNeg }}
      />
      {/* Grid & solder pads */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            radial-gradient(${theme.padRing} 2px, ${theme.socketHole} 2px, transparent 3px),
            linear-gradient(to right, ${isWhite ? 'rgba(148,163,184,0.38)' : 'rgba(255,255,255,0.06)'} 1px, transparent 1px),
            linear-gradient(to bottom, ${isWhite ? 'rgba(148,163,184,0.38)' : 'rgba(255,255,255,0.06)'} 1px, transparent 1px)
          `,
          backgroundSize: '18px 18px',
          backgroundPosition: 'center',
        }}
      />
      {/* Ambient studio glow */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${theme.glowInner}, transparent 75%)`,
        }}
      />
      {/* Accent frame pill */}
      <span
        className="absolute right-2 bottom-1.5 w-8 h-1.5 rounded-full shadow"
        style={{ backgroundColor: item.accentColor }}
      />
    </div>
  );
};

export const SparksShopModal: React.FC<SparksShopModalProps> = ({
  onClose,
  onToast,
  onOpenSparksPacks,
}) => {
  const [progress, setProgress] = useState<GameProgressState>(() => gameProgressService.getState());
  const [activeCategory, setActiveCategory] = useState<'all' | ShopItemCategory>('all');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    return gameProgressService.subscribe((next) => setProgress(next));
  }, []);

  const handleAction = (item: ShopItem) => {
    const unlocked = !item.consumable && progress.unlockedShopItems.includes(item.id);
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
      const msg =
        item.id === 'perk_overload_shield'
          ? 'Overload Shield active for +24h!'
          : item.id === 'perk_extra_slots'
          ? `Save limit expanded to ${gameProgressService.getMaxSaveSlots()} slots!`
          : item.id === 'perk_hint_bundle_10'
          ? `+10 Hint Tokens added (${gameProgressService.getHintTokens()} total)!`
          : `Unlocked & equipped "${item.name}"!`;
      setStatusMsg({ type: 'success', text: msg });
      onToast?.('success', 'Sparks Store', msg);
    } else {
      soundFX.playClick(0.7);
      NativeBridge.haptic('warning');
      setStatusMsg({ type: 'error', text: res.reason || 'Not enough Sparks.' });
    }
  };

  const filteredItems =
    activeCategory === 'all' ? SHOP_ITEMS : SHOP_ITEMS.filter((i) => i.category === activeCategory);

  const shieldActive = progress.overloadShieldUntil > Date.now();
  const maxSlots = BASE_SAVE_SLOTS + (progress.extraSaveSlots || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4 animate-in fade-in">
      <div className="w-full max-w-2xl glass-modal rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col gap-3.5 font-sans text-slate-200 max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-base text-white truncate">Sparks Store</h2>
              <p className="text-[11px] text-slate-400 truncate">
                3D mats, animated wires &amp; lab utility perks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                soundFX.playClick(1.1);
                NativeBridge.haptic('light');
                onOpenSparksPacks?.();
              }}
              className="px-2.5 py-1.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 flex items-center gap-1.5 transition active:scale-95"
              title="Get more Sparks Packs"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span className="font-display font-bold text-sm text-amber-300">
                {progress.sparks.toLocaleString()}
              </span>
              {onOpenSparksPacks && (
                <Plus className="w-3.5 h-3.5 text-amber-200 bg-amber-400/20 rounded-full p-0.5" />
              )}
            </button>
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {[
              { id: 'all', label: `All (${SHOP_ITEMS.length})`, icon: Sparkles },
              { id: 'board', label: '3D Mats & PCBs', icon: Grid },
              { id: 'wire', label: 'Wire Skins', icon: Cable },
              { id: 'perk', label: 'Lab Perks', icon: Shield },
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1 max-h-[54vh]">
          {filteredItems.map((item) => {
            const isConsumable = Boolean(item.consumable);
            const isUnlocked = !isConsumable && progress.unlockedShopItems.includes(item.id);
            const isEquipped =
              !isConsumable &&
              ((item.category === 'wire' && progress.equippedWireStyle === item.id) ||
                (item.category === 'board' && progress.equippedBoardStyle === item.id) ||
                (item.category === 'perk' && isUnlocked));
            const canAfford = progress.sparks >= item.cost;
            const deficit = Math.max(0, item.cost - progress.sparks);

            const perkStatusText =
              item.id === 'perk_overload_shield'
                ? shieldActive
                  ? `Active • ${formatShieldRemaining(progress.overloadShieldUntil)}`
                  : 'Protects components for 24h'
                : item.id === 'perk_extra_slots'
                ? `Current limit: ${maxSlots} local save slots`
                : item.id === 'perk_hint_bundle_10'
                ? `Current balance: ${progress.hintTokens || 0} hint tokens`
                : isUnlocked
                ? 'Permanently unlocked on this device'
                : 'Unlocks all 15 mission clues forever';

            return (
              <div
                key={item.id}
                className={`glass-panel rounded-2xl p-3 flex flex-col justify-between gap-2.5 border transition ${
                  isEquipped
                    ? 'border-emerald-400/50 bg-emerald-950/15'
                    : 'border-white/10 hover:border-amber-400/40'
                }`}
              >
                {/* Visual Preview Swatch */}
                {item.category === 'wire' && <WirePreviewSwatch item={item} />}
                {item.category === 'board' && <BoardPreviewSwatch item={item} />}
                {item.category === 'perk' && (
                  <div
                    className="w-full h-11 rounded-xl px-3 border border-white/15 flex items-center justify-between"
                    style={{
                      background: `linear-gradient(135deg, ${item.previewColor}, #0f172a)`,
                    }}
                  >
                    <div className="flex items-center gap-2 text-white">
                      {item.id === 'perk_overload_shield' ? (
                        <Shield className="w-4 h-4 text-cyan-300" />
                      ) : item.id === 'perk_extra_slots' ? (
                        <Layers className="w-4 h-4 text-emerald-300" />
                      ) : (
                        <Lightbulb className="w-4 h-4 text-amber-300" />
                      )}
                      <span className="text-[11px] font-bold text-white/95 truncate">
                        {perkStatusText}
                      </span>
                    </div>
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <h4 className="font-bold text-sm text-white truncate">{item.name}</h4>
                    {isEquipped ? (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold shrink-0">
                        ACTIVE
                      </span>
                    ) : item.badge ? (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-white/10 text-amber-200 border border-white/15 font-bold shrink-0">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {item.description}
                  </p>
                </div>

                {/* Action Button or Need More Sparks CTA */}
                {isEquipped ? (
                  <button
                    disabled
                    className="w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{item.category === 'perk' ? 'Unlocked' : 'Equipped'}</span>
                  </button>
                ) : isUnlocked ? (
                  <button
                    onClick={() => handleAction(item)}
                    className="w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 active:scale-95 transition"
                  >
                    <span>Equip Style</span>
                  </button>
                ) : canAfford ? (
                  <button
                    onClick={() => handleAction(item)}
                    className="w-full py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 active:scale-95 shadow-md transition"
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {isConsumable ? 'Buy' : 'Unlock'} for {item.cost} Sparks
                    </span>
                  </button>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <div className="w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-between bg-slate-900/90 text-slate-400 border border-white/10">
                      <span className="flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-400/70" />
                        <span>{item.cost} Sparks</span>
                      </span>
                      <span className="text-rose-300 text-[10px]">Need {deficit} more</span>
                    </div>
                    {onOpenSparksPacks && (
                      <button
                        onClick={() => {
                          soundFX.playClick(1.15);
                          NativeBridge.haptic('light');
                          onOpenSparksPacks();
                        }}
                        className="w-full py-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 bg-gradient-to-r from-cyan-500/20 to-amber-500/20 hover:from-cyan-500/30 hover:to-amber-500/30 text-amber-200 border border-amber-400/40 active:scale-95 transition"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
                        <span>Need More Sparks? Get Packs</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Sparks Pack Promo Bar */}
        {onOpenSparksPacks && (
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Grab <strong className="text-amber-300">500</strong> or{' '}
              <strong className="text-amber-300">1,500 Sparks</strong> packs anytime.
            </span>
            <button
              onClick={() => {
                soundFX.playClick(1.15);
                NativeBridge.haptic('light');
                onOpenSparksPacks();
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 transition"
            >
              <Zap className="w-3.5 h-3.5 fill-slate-950" />
              <span>Sparks Packs</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
