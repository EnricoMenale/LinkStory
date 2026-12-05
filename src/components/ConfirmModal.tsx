import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { usePreferences } from '../lib/preferences';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
}) => {
  const { tr } = usePreferences();

  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-queens-coralDeep text-white hover:opacity-90'
      : tone === 'warning'
      ? 'bg-amber-600 text-white hover:bg-amber-700'
      : 'bg-queens-skyDeep text-white hover:bg-[#234994]';

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
            tone === 'danger'
              ? 'border-queens-coral/50 bg-queens-coralSoft text-queens-coralDeep'
              : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/50 dark:bg-amber-950/70 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 text-sm leading-relaxed text-queens-ink">
          {message}
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-muted transition hover:bg-queens-canvas disabled:opacity-50"
        >
          {cancelLabel ?? tr('Annulla', 'Cancel')}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => void onConfirm()}
          className={`rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition disabled:opacity-50 ${confirmBtnClass}`}
        >
          {loading ? tr('Attendere...', 'Please wait...') : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
