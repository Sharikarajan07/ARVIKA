import { useTheme } from '../../contexts/ThemeContext';
import { Card } from '../ui/Primitives';

export function ThemePreview() {
  const { activeTokens, branding, getLogoUrl } = useTheme();
  const logoUrl = getLogoUrl();

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold">Live Theme Preview</h3>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Preview sidebar, cards, buttons, inputs, and table styling before saving.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {['--brand-primary', '--brand-secondary', '--brand-accent', '--sidebar-background'].map((token) => (
            <span
              key={token}
              title={token}
              className="w-5 h-5 rounded-full border border-black/15"
              style={{ backgroundColor: activeTokens[token as keyof typeof activeTokens] }}
            />
          ))}
        </div>
      </div>

      <div
        className="rounded-xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[210px]"
        style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--app-background)' }}
      >
        {/* Mini Sidebar */}
        <div
          className="md:col-span-3 p-3 space-y-2"
          style={{ backgroundColor: 'var(--sidebar-background)', color: 'var(--sidebar-text)' }}
        >
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            {logoUrl ? (
              <div className="w-6 h-6 rounded bg-white p-0.5 flex items-center justify-center">
                <img src={logoUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
              </div>
            ) : (
              <div
                className="w-6 h-6 rounded text-xs font-bold flex items-center justify-center"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
              >
                A
              </div>
            )}
            <span className="text-xs font-semibold truncate">{branding?.business_name || 'ARVIKA'}</span>
          </div>
          <div
            className="px-2 py-1.5 rounded text-xs font-medium"
            style={{ backgroundColor: 'var(--sidebar-active-bg)', color: 'var(--sidebar-active-text)' }}
          >
            Dashboard
          </div>
          <div className="px-2 py-1 rounded text-xs opacity-75">Customers</div>
          <div className="px-2 py-1 rounded text-xs opacity-75">Quotations</div>
        </div>

        {/* Mini Workspace */}
        <div className="md:col-span-9 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border p-2.5" style={{ backgroundColor: 'var(--surface-background)', borderColor: 'var(--border-color)' }}>
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>Sample Metric</p>
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>₹76,000.00</p>
            </div>
            <div className="rounded-lg border p-2.5 flex items-center justify-between" style={{ backgroundColor: 'var(--surface-background)', borderColor: 'var(--border-color)' }}>
              <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>Primary Action</span>
              <span
                className="px-2.5 py-1 rounded text-[11px] font-medium"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
              >
                Create
              </span>
            </div>
          </div>

          <div className="rounded-lg border p-2.5 space-y-2" style={{ backgroundColor: 'var(--surface-background)', borderColor: 'var(--border-color)' }}>
            <div className="flex gap-2">
              <div className="flex-1 rounded px-2 py-1 text-[11px] border" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                Sample form field...
              </div>
              <span
                className="px-2 py-1 rounded text-[11px] font-medium"
                style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
              >
                Paid
              </span>
            </div>
            <div className="text-[11px] flex justify-between pt-1 border-t" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
              <span>INV-2026-0001</span>
              <span style={{ color: 'var(--text-primary)' }}>₹18,500.00</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
