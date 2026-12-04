import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { usePreferences } from '../lib/preferences';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-md',
  children,
}) => {
  const { tr } = usePreferences();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ls-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl border border-queens-border bg-white shadow-soft overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-queens-border bg-queens-canvas/70 px-5 py-4">
          <div>
            <h2
              id="ls-modal-title"
              className="text-base font-bold text-queens-ink"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-queens-muted">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-queens-muted transition-colors hover:bg-slate-200/60 hover:text-queens-ink"
            aria-label={tr('Chiudi finestra', 'Close dialog')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};
