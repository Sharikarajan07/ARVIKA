import { useId, useState, type CSSProperties, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Receipt,
  Ruler,
  ShieldCheck,
  User as UserIcon
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { buildThemeTokens } from '../utils/themeEngine';

export function AuthPage(props: {
  mode: 'login' | 'setup';
  businessName: string;
  username: string;
  password: string;
  confirmPassword: string;
  error: string;
  notice: string;
  submitting: boolean;
  onUsernameChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onConfirmPasswordChange: (v: string) => void;
  onSubmit: (e: FormEvent) => Promise<void>;
}) {
  const { getLogoUrl, activePalette } = useTheme();
  const lightTokens = buildThemeTokens(activePalette, 'light');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const usernameId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const logoUrl = getLogoUrl();
  const isSetup = props.mode === 'setup';
  const passwordMismatch = isSetup && props.confirmPassword.length > 0 && props.password !== props.confirmPassword;

  const highlights = [
    {
      icon: Ruler,
      title: 'Square-Feet & Epoxy Estimating',
      desc: 'Room-by-room decimal and feet/inches area math with work item breakdowns.'
    },
    {
      icon: Receipt,
      title: 'Quotations, Invoices & A4 Print',
      desc: 'Convert quotations into invoices, track payments, and print branded A4 documents.'
    },
    {
      icon: ShieldCheck,
      title: 'Offline-First SQLite Security',
      desc: 'Bound strictly to 127.0.0.1 with local SQLite storage and verified backups.'
    }
  ];

  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-12"
      style={{
        ...(lightTokens as unknown as CSSProperties),
        backgroundColor: lightTokens['--app-background'],
        color: lightTokens['--text-primary']
      }}
    >
      {/* Left Brand Showcase Panel */}
      <aside
        className="hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col justify-between p-10 relative overflow-hidden"
        style={{
          backgroundColor: 'var(--sidebar-background)',
          color: 'var(--sidebar-text)'
        }}
      >
        {/* Subtle Top Gold Architectural Accent Line */}
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 h-1"
          style={{ backgroundColor: lightTokens['--brand-primary'] }}
        />

        {/* Top Brand Identity */}
        <div className="relative z-10 flex items-center gap-3.5">
          {logoUrl ? (
            <div
              className="w-36 h-24 rounded-xl border p-2 flex items-center justify-center shrink-0 overflow-hidden"
              style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-surface)' }}
            >
              <img src={logoUrl} alt={props.businessName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center font-bold text-lg shadow-sm shrink-0"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              A
            </div>
          )}
          <div className="min-w-0">
            <p className="text-lg font-bold tracking-tight leading-tight">ARVIKA</p>
            <p className="text-xs truncate" style={{ color: 'var(--sidebar-muted)' }}>
              {props.businessName}
            </p>
          </div>
        </div>

        {/* Middle Hero & Capabilities */}
        <div className="relative z-10 space-y-8 my-auto py-8">
          <div className="space-y-3">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--sidebar-surface)',
                color: 'var(--sidebar-text)'
              }}
            >
              Local Business Suite
            </span>
            <h1 className="text-3xl font-bold tracking-tight leading-snug">
              Precision billing, quotations &amp; business control.
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--sidebar-muted)' }}>
              Manage customers, square-feet epoxy estimates, quotations, invoices, and payments in one fast, offline-first workspace.
            </p>
          </div>

          <div className="space-y-4">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: 'var(--sidebar-surface)',
                      color: 'var(--brand-primary)'
                    }}
                  >
                    <Icon size={17} strokeWidth={1.75} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold leading-snug">{item.title}</p>
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--sidebar-muted)' }}>
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Status Bar */}
        <div
          className="relative z-10 pt-6 border-t flex items-center justify-between text-xs"
          style={{ borderColor: 'var(--sidebar-border)', color: 'var(--sidebar-muted)' }}
        >
          <span>Loopback 127.0.0.1 · Local SQLite</span>
          <span>v0.1.0</span>
        </div>
      </aside>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-7 xl:col-span-7 flex flex-col justify-between p-6 sm:p-10">
        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center gap-2.5">
          {logoUrl ? (
            <div
              className="w-16 h-11 rounded-lg border p-1 flex items-center justify-center shrink-0 overflow-hidden"
              style={{ backgroundColor: 'var(--sidebar-background)', borderColor: 'var(--border-color)' }}
            >
              <img src={logoUrl} alt={props.businessName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              A
            </div>
          )}
          <div>
            <p className="text-sm font-bold leading-tight">ARVIKA</p>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {props.businessName}
            </p>
          </div>
        </div>

        {/* Centered Auth Card */}
        <div className="w-full max-w-[420px] mx-auto my-auto py-8">
          <div
            className="themed-surface border rounded-2xl shadow-lg p-7 sm:p-8 space-y-6"
            style={{ borderColor: 'var(--border-color)' }}
          >
            {/* Card Header */}
            <div className="space-y-1.5">
              <span
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--brand-primary-soft)',
                  color: 'var(--brand-primary-text)'
                }}
              >
                {isSetup ? 'First-Run Setup' : 'Workspace Sign In'}
              </span>
              <h2 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {isSetup ? 'Create administrator account' : 'Welcome back'}
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {isSetup
                  ? `Set up your local administrator credentials for ${props.businessName}.`
                  : `Sign in to access ${props.businessName} quotations, invoices, and reports.`}
              </p>
            </div>

            {/* Alerts */}
            {props.error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--status-danger-soft)',
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)'
                }}
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{props.error}</span>
              </div>
            )}
            {props.notice && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--status-success-soft)',
                  borderColor: 'var(--status-success)',
                  color: 'var(--status-success)'
                }}
              >
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span>{props.notice}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={props.onSubmit} className="space-y-4">
              <div>
                <label htmlFor={usernameId} className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Username
                </label>
                <div className="relative">
                  <UserIcon
                    size={15}
                    strokeWidth={1.75}
                    className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-secondary)' }}
                  />
                  <input
                    id={usernameId}
                    required
                    autoFocus
                    autoComplete="username"
                    placeholder="Enter username"
                    value={props.username}
                    onChange={(e) => props.onUsernameChange(e.target.value)}
                    className="themed-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm transition-shadow"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={passwordId} className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Password{isSetup ? ' (minimum 8 characters)' : ''}
                </label>
                <div className="relative">
                  <Lock
                    size={15}
                    strokeWidth={1.75}
                    className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-secondary)' }}
                  />
                  <input
                    id={passwordId}
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    minLength={isSetup ? 8 : 1}
                    placeholder="Enter password"
                    value={props.password}
                    onChange={(e) => props.onPasswordChange(e.target.value)}
                    className="themed-input w-full rounded-xl pl-9 pr-10 py-2.5 text-sm transition-shadow"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:opacity-80 cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div>
                  <label htmlFor={confirmId} className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock
                      size={15}
                      strokeWidth={1.75}
                      className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--text-secondary)' }}
                    />
                    <input
                      id={confirmId}
                      required
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      minLength={8}
                      placeholder="Re-enter password"
                      value={props.confirmPassword}
                      onChange={(e) => props.onConfirmPasswordChange(e.target.value)}
                      className="themed-input w-full rounded-xl pl-9 pr-10 py-2.5 text-sm transition-shadow"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:opacity-80 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {passwordMismatch && (
                    <p className="text-[11px] mt-1" style={{ color: 'var(--status-danger)' }}>
                      Passwords do not match yet.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={props.submitting}
                className="themed-btn-primary w-full rounded-xl py-2.5 px-4 text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-60 cursor-pointer mt-1"
              >
                <span>
                  {props.submitting
                    ? isSetup
                      ? 'Creating account...'
                      : 'Signing in...'
                    : isSetup
                      ? 'Create Administrator Account'
                      : 'Sign In to Workspace'}
                </span>
                {!props.submitting && <ArrowRight size={16} strokeWidth={2} />}
              </button>
            </form>

            {/* Footer Note */}
            <div
              className="pt-4 border-t flex items-center justify-between text-[11px]"
              style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-center gap-1">
                <ShieldCheck size={13} style={{ color: 'var(--brand-primary-text)' }} />
                <span>Offline Session · scrypt Auth</span>
              </span>
              <span>HttpOnly Cookie</span>
            </div>
          </div>
        </div>

        {/* Bottom Copyright / Subtle Info */}
        <p className="text-center text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          ARVIKA Business Management Software · Local Windows Application
        </p>
      </main>
    </div>
  );
}
