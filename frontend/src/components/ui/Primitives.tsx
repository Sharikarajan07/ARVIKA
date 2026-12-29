import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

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
    variantClasses = 'border hover:opacity-90';
    style = {
      backgroundColor: 'var(--surface-background)',
      color: 'var(--text-primary)',
      borderColor: 'var(--border-color)'
    };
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 cursor-pointer ${pad} ${variantClasses} ${className}`}
    >
      {children}
    </button>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const { label, className = '', ...rest } = props;
  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </label>
      )}
      <input
        {...rest}
        className={`themed-input w-full rounded-lg px-3 py-2 text-sm transition-shadow ${className}`}
      />
    </div>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const { label, className = '', children, ...rest } = props;
  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </label>
      )}
      <select
        {...rest}
        className={`themed-input w-full rounded-lg px-3 py-2 text-sm transition-shadow ${className}`}
      >
        {children}
      </select>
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
          style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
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
