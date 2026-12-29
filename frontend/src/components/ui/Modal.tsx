import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './Primitives';

export function Modal(props: {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { open, title, subtitle, maxWidthClass = 'max-w-xl', onClose, children } = props;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px] overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidthClass} rounded-2xl border shadow-2xl overflow-hidden my-auto`}
        style={{
          backgroundColor: 'var(--modal-background)',
          borderColor: 'var(--border-color)',
          color: 'var(--text-primary)'
        }}
      >
        <div
          className="px-6 py-4 border-b flex items-start justify-between gap-4"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <h3 className="text-base font-semibold tracking-tight">{title}</h3>
            {subtitle && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:opacity-75 transition-opacity cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-6 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={props.open} title={props.title} maxWidthClass="max-w-md" onClose={props.onCancel}>
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: props.danger ? 'var(--status-danger-soft)' : 'var(--brand-primary-soft)',
              color: props.danger ? 'var(--status-danger)' : 'var(--brand-primary)'
            }}
          >
            <AlertTriangle size={18} strokeWidth={1.8} />
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {props.description}
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
          <Button type="button" variant="secondary" size="sm" disabled={props.busy} onClick={props.onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={props.danger ? 'danger' : 'primary'}
            size="sm"
            disabled={props.busy}
            onClick={props.onConfirm}
          >
            {props.busy ? 'Please wait...' : props.confirmLabel || 'Confirm'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
