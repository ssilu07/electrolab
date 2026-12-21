import React from 'react';
import { ToastNotification } from '../types/circuit';
import { AlertCircle, CheckCircle, Info, Zap, X } from 'lucide-react';

interface ToastProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
  hasBottomActionBar?: boolean;
}

export const ToastContainer: React.FC<ToastProps> = ({
  toasts,
  onDismiss,
  hasBottomActionBar = false,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      style={{
        bottom: hasBottomActionBar
          ? 'calc(var(--ad-banner-height, 0px) + max(164px, env(safe-area-inset-bottom, 0px) + 154px))'
          : 'calc(var(--ad-banner-height, 0px) + 96px)',
      }}
      className="fixed z-50 flex flex-col gap-1.5 sm:gap-2.5 pointer-events-none left-1/2 -translate-x-1/2 w-[calc(100vw-24px)] max-w-[340px] sm:!bottom-auto sm:top-[62px] sm:left-auto sm:right-4 sm:translate-x-0 sm:w-auto sm:max-w-sm"
    >
      {toasts.map((toast) => {
        let borderColor = 'game-card-cyan';
        let Icon = Info;
        let iconColor = 'text-cyan-400';

        if (toast.type === 'danger') {
          borderColor = 'border-red-400/70 border-b-red-900 shadow-red-500/25';
          Icon = Zap;
          iconColor = 'text-red-400';
        } else if (toast.type === 'warning') {
          borderColor = 'game-card-amber';
          Icon = AlertCircle;
          iconColor = 'text-amber-400';
        } else if (toast.type === 'success') {
          borderColor = 'game-card-emerald';
          Icon = CheckCircle;
          iconColor = 'text-emerald-400';
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto game-card flex items-start gap-2 sm:gap-3 px-2.5 py-2 sm:p-3.5 rounded-xl sm:rounded-2xl ${borderColor} animate-in slide-in-from-bottom-2 sm:slide-in-from-right duration-200`}
          >
            <Icon className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${iconColor} mt-0.5`} />
            <div className="flex-1 min-w-0 flex flex-col">
              <span className="font-display text-[11px] sm:text-xs font-bold text-white tracking-wider uppercase truncate">{toast.title}</span>
              <p className="text-[11px] text-slate-200 leading-tight sm:leading-snug mt-0.5 line-clamp-2">{toast.message}</p>
              {toast.action && (
                <button
                  onClick={() => {
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="mt-1.5 sm:mt-2 self-start game-btn game-btn-cyan px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-lg border-b-[3px] text-[10px] sm:text-[11px] font-bold"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 sm:p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
