import React from 'react';
import { ToastNotification } from '../types/circuit';
import { AlertCircle, CheckCircle, Info, Zap, X } from 'lucide-react';

interface ToastProps {
  toasts: ToastNotification[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      style={{ top: 'calc(max(6px, env(safe-area-inset-top, 0px)) + 54px)' }}
      className="fixed right-3 sm:right-4 z-50 flex flex-col gap-2.5 max-w-sm pointer-events-none"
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
            className={`pointer-events-auto game-card flex items-start gap-3 p-3.5 rounded-2xl ${borderColor} animate-in slide-in-from-right duration-200`}
          >
            <Icon className={`w-5 h-5 shrink-0 ${iconColor} mt-0.5`} />
            <div className="flex-1 flex flex-col">
              <span className="font-display text-xs font-bold text-white tracking-wider uppercase">{toast.title}</span>
              <p className="text-[11px] text-slate-200 leading-snug mt-0.5">{toast.message}</p>
              {toast.action && (
                <button
                  onClick={() => {
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="mt-2 self-start game-btn game-btn-cyan px-3 py-1 rounded-lg border-b-[3px] text-[11px] font-bold"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
