import { useTheme } from '../../contexts/ThemeContext';
import { Badge, Card } from '../ui/Primitives';

export function ThemePreview() {
  const { activeTokens, branding, getLogoUrl } = useTheme();
  const logoUrl = getLogoUrl();

  const swatches: Array<{ key: keyof typeof activeTokens; label: string }> = [
    { key: '--brand-primary', label: 'Primary' },
    { key: '--brand-secondary', label: 'Secondary' },
    { key: '--brand-accent', label: 'Accent' },
    { key: '--sidebar-background', label: 'Sidebar' },
    { key: '--app-background', label: 'Page' },
    { key: '--surface-background', label: 'Card' }
  ];

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Live Theme Preview</h3>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Preview sidebar, header, cards, buttons, inputs, badges, and table styling before saving.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {swatches.map(({ key, label }) => (
            <span
              key={key}
              title={`${label}: ${activeTokens[key]}`}
              className="w-5 h-5 rounded-full border"
              style={{ backgroundColor: activeTokens[key], borderColor: 'var(--border-color)' }}
            />
          ))}
        </div>
      </div>

      <div
        className="rounded-xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[220px]"
        style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--app-background)' }}
      >
        {/* Mini Sidebar */}
        <div
          className="md:col-span-3 p-3 space-y-2"
          style={{ backgroundColor: 'var(--sidebar-background)', color: 'var(--sidebar-text)' }}
        >
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: 'var(--sidebar-border)' }}>
            {logoUrl ? (
              <div
                className="w-11 h-7 rounded border p-0.5 flex items-center justify-center shrink-0"
                style={{ borderColor: 'var(--sidebar-border)', backgroundColor: 'var(--sidebar-surface)' }}
              >
                <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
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
            <div className="rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: 'var(--surface-background)', borderColor: 'var(--border-color)' }}>
              <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>Actions</span>
              <div className="flex gap-1.5">
                <span
                  className="px-2.5 py-1 rounded text-[11px] font-medium"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
                >
                  Primary
                </span>
                <span
                  className="px-2.5 py-1 rounded text-[11px] font-medium border"
                  style={{
                    backgroundColor: 'var(--btn-secondary-bg)',
                    color: 'var(--btn-secondary-fg)',
                    borderColor: 'var(--btn-secondary-border)'
                  }}
                >
                  Secondary
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border p-2.5 space-y-2" style={{ backgroundColor: 'var(--surface-background)', borderColor: 'var(--border-color)' }}>
            <div className="flex gap-2 items-center">
              <div
                className="flex-1 rounded px-2 py-1 text-[11px] border"
                style={{
                  backgroundColor: 'var(--input-background)',
                  borderColor: 'var(--input-border)',
                  color: 'var(--text-secondary)'
                }}
              >
                Sample form input...
              </div>
              <Badge tone="success">Paid</Badge>
              <Badge tone="secondary">Turquoise</Badge>
            </div>
            <div className="text-[11px] flex justify-between pt-1.5 border-t" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
              <span>INV-2026-0001</span>
              <span style={{ color: 'var(--text-primary)' }}>₹18,500.00</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
