import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function Card(props: { children: ReactNode; className?: string; padding?: string }) {
  return (
    <section
      className={`themed-surface border rounded-2xl ${props.padding || 'p-5'} ${props.className || ''}`}
      style={{ borderColor: 'var(--border-color)' }}
    >
      {props.children}
    </section>
  );
}

export function PageHeader(props: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
      <div>
        <h2 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {props.title}
        </h2>
        {props.subtitle && (
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {props.subtitle}
          </p>
        )}
      </div>
      {props.actions && <div className="flex flex-wrap items-center gap-2">{props.actions}</div>}
    </div>
  );
}

export function Button(
  props: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
    size?: 'sm' | 'md';
  }
) {
  const { variant = 'primary', size = 'md', className = '', children, ...rest } = props;
  const pad = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  let variantClasses = 'themed-btn-primary shadow-xs';
  let style: Record<string, string> | undefined;

  if (variant === 'secondary') {
    variantClasses = 'themed-btn-secondary';
  } else if (variant === 'danger') {
    variantClasses = 'text-white hover:opacity-90';
    style = {
      backgroundColor: 'var(--status-danger)'
    };
  } else if (variant === 'ghost') {
    variantClasses = 'hover:opacity-80';
    style = { color: 'var(--text-secondary)' };
  }

  return (
    <button
      {...rest}
      style={style}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${pad} ${variantClasses} ${className}`}
    >
      {children}
    </button>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }) {
  const autoId = useId();
  const { label, error, id, className = '', ...rest } = props;
  const fieldId = id || autoId;
  const errorId = `${fieldId}-error`;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </label>
      )}
      <input
        {...rest}
        id={fieldId}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={error ? errorId : rest['aria-describedby']}
        style={error ? { borderColor: 'var(--status-danger)' } : undefined}
        className={`themed-input w-full rounded-lg px-3 py-2 text-sm transition-shadow ${className}`}
      />
      {error && (
        <p id={errorId} className="text-[11px] mt-1" style={{ color: 'var(--status-danger)' }}>
          {error}
        </p>
      )}
    </div>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string }) {
  const autoId = useId();
  const { label, error, id, className = '', children, ...rest } = props;
  const fieldId = id || autoId;
  const errorId = `${fieldId}-error`;
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </label>
      )}
      <select
        {...rest}
        id={fieldId}
        aria-invalid={error ? true : rest['aria-invalid']}
        aria-describedby={error ? errorId : rest['aria-describedby']}
        style={error ? { borderColor: 'var(--status-danger)' } : undefined}
        className={`themed-input w-full rounded-lg px-3 py-2 text-sm transition-shadow ${className}`}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="text-[11px] mt-1" style={{ color: 'var(--status-danger)' }}>
          {error}
        </p>
      )}
    </div>
  );
}

export function Alert(props: {
  tone?: 'danger' | 'success' | 'warning' | 'info';
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  const { tone = 'info', children, onDismiss, className = '' } = props;
  const toneMap: Record<string, { bg: string; border: string; fg: string; Icon: typeof Info }> = {
    danger: {
      bg: 'var(--status-danger-soft)',
      border: 'var(--status-danger)',
      fg: 'var(--status-danger)',
      Icon: AlertCircle
    },
    success: {
      bg: 'var(--status-success-soft)',
      border: 'var(--status-success)',
      fg: 'var(--status-success)',
      Icon: CheckCircle2
    },
    warning: {
      bg: 'var(--status-warning-soft)',
      border: 'var(--status-warning)',
      fg: 'var(--status-warning)',
      Icon: AlertCircle
    },
    info: {
      bg: 'var(--brand-secondary-soft)',
      border: 'var(--brand-secondary-text)',
      fg: 'var(--brand-secondary-text)',
      Icon: Info
    }
  };
  const cfg = toneMap[tone];
  const Icon = cfg.Icon;

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm flex items-start justify-between gap-3 ${className}`}
      style={{
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
        color: cfg.fg
      }}
    >
      <div className="flex items-start gap-2 min-w-0">
        <Icon size={15} className="shrink-0 mt-0.5" />
        <div className="min-w-0">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-0.5 rounded hover:opacity-75 transition-opacity shrink-0 cursor-pointer"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export function Badge(props: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'brand' | 'secondary';
}) {
  const tone = props.tone || 'neutral';
  const styles: Record<string, { bg: string; fg: string }> = {
    brand: { bg: 'var(--brand-primary-soft)', fg: 'var(--brand-primary-text)' },
    secondary: { bg: 'var(--brand-secondary-soft)', fg: 'var(--brand-secondary-text)' },
    success: { bg: 'var(--status-success-soft)', fg: 'var(--status-success)' },
    warning: { bg: 'var(--status-warning-soft)', fg: 'var(--status-warning)' },
    danger: { bg: 'var(--status-danger-soft)', fg: 'var(--status-danger)' },
    neutral: { bg: 'var(--surface-muted)', fg: 'var(--text-secondary)' }
  };
  const s = styles[tone];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase"
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      {props.children}
    </span>
  );
}

export function EmptyState(props: { icon?: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-2">
      {props.icon && (
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center"
          style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary-text)' }}
        >
          {props.icon}
        </div>
      )}
      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
        {props.title}
      </p>
      <p className="text-xs max-w-sm" style={{ color: 'var(--text-secondary)' }}>
        {props.description}
      </p>
      {props.action && <div className="mt-2">{props.action}</div>}
    </div>
  );
}
