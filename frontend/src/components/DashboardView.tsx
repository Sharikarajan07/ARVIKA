import {
  ArrowUpRight,
  Clock,
  CreditCard,
  FilePlus2,
  FileText,
  IndianRupee,
  PackagePlus,
  Receipt,
  TrendingUp,
  UserPlus,
  Users
} from 'lucide-react';
import { formatINR, type DashboardResponse } from '../api';
import { useTheme } from '../contexts/ThemeContext';
import type { NavTab } from './layout/AppSidebar';
import { Badge, Button, Card } from './ui/Primitives';

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'brand' | 'neutral' | 'secondary' {
  switch (status) {
    case 'paid':
    case 'converted':
    case 'accepted':
      return 'success';
    case 'partial':
    case 'sent':
      return 'warning';
    case 'cancelled':
    case 'rejected':
      return 'danger';
    default:
      return 'secondary';
  }
}

export function DashboardView(props: {
  dashboard: DashboardResponse | null;
  businessName: string;
  gstEnabled: boolean;
  onNavigate: (tab: NavTab) => void;
}) {
  const { dashboard, businessName, onNavigate } = props;
  const { getLogoUrl } = useTheme();
  const logoUrl = getLogoUrl();

  if (!dashboard) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard metrics">
        <Card className="h-20 animate-pulse">
          <div className="h-full flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
              <div className="space-y-2">
                <div className="h-4 w-44 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
                <div className="h-3 w-56 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
              </div>
            </div>
            <div className="hidden sm:flex gap-2">
              <div className="h-8 w-28 rounded-lg" style={{ backgroundColor: 'var(--surface-muted)' }} />
              <div className="h-8 w-24 rounded-lg" style={{ backgroundColor: 'var(--surface-muted)' }} />
            </div>
          </div>
        </Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="h-24 animate-pulse">
              <div className="flex items-center justify-between h-full">
                <div className="space-y-2">
                  <div className="h-3 w-24 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
                  <div className="h-6 w-32 rounded" style={{ backgroundColor: 'var(--surface-muted)' }} />
                </div>
                <div className="w-11 h-11 rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
              </div>
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2 h-56 animate-pulse">
            <div className="h-4 w-48 rounded mb-4" style={{ backgroundColor: 'var(--surface-muted)' }} />
            <div className="h-36 w-full rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
          </Card>
          <Card className="h-56 animate-pulse">
            <div className="h-4 w-32 rounded mb-4" style={{ backgroundColor: 'var(--surface-muted)' }} />
            <div className="h-36 w-full rounded-xl" style={{ backgroundColor: 'var(--surface-muted)' }} />
          </Card>
        </div>
      </div>
    );
  }

  const kpis = [
    { label: 'Total Sales', value: formatINR(dashboard.sales.total_sales_paise), icon: IndianRupee, accent: 'var(--brand-primary-text)', soft: 'var(--brand-primary-soft)' },
    { label: 'Total Invoices', value: String(dashboard.counts.invoices), icon: Receipt, accent: 'var(--brand-secondary-text)', soft: 'var(--brand-secondary-soft)' },
    { label: 'Amount Received', value: formatINR(dashboard.sales.total_collected_paise), icon: CreditCard, accent: 'var(--status-success)', soft: 'var(--status-success-soft)' },
    { label: 'Outstanding Amount', value: formatINR(dashboard.sales.total_pending_paise), icon: Clock, accent: 'var(--status-warning)', soft: 'var(--status-warning-soft)' },
    { label: 'Total Customers', value: String(dashboard.counts.customers), icon: Users, accent: 'var(--brand-secondary-text)', soft: 'var(--brand-secondary-soft)' },
    { label: 'Pending Quotations', value: String(dashboard.counts.pending_quotations ?? dashboard.counts.quotations), icon: FileText, accent: 'var(--brand-primary-text)', soft: 'var(--brand-primary-soft)' }
  ];

  const monthly = dashboard.monthly_revenue || [];
  const maxVal = Math.max(1, ...monthly.map((m) => Math.max(m.invoiced_paise, m.collected_paise)));

  const totalSales = dashboard.sales.total_sales_paise;
  const collectedPct = totalSales > 0 ? Math.round((dashboard.sales.total_collected_paise / totalSales) * 100) : 0;
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (collectedPct / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Executive Brand Strip & Quick Actions */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {logoUrl ? (
            <div
              className="w-24 h-14 rounded-xl border p-1.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden"
              style={{
                backgroundColor: 'var(--sidebar-background)',
                borderColor: 'var(--border-color)'
              }}
            >
              <img src={logoUrl} alt={businessName} className="w-full h-full object-contain" />
            </div>
          ) : (
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg shrink-0"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              A
            </div>
          )}
          <div>
            <h2 className="text-base font-bold tracking-tight">{businessName}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Local SQLite Workspace · {dashboard.counts.items} catalog item(s) · {dashboard.counts.suppliers} supplier(s)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onNavigate('quotations')}>
            <FilePlus2 size={14} strokeWidth={1.75} />
            <span>New Quotation</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('invoices')}>
            <Receipt size={14} strokeWidth={1.75} />
            <span>New Invoice</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('customers')}>
            <UserPlus size={14} strokeWidth={1.75} />
            <span>Add Customer</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('items')}>
            <PackagePlus size={14} strokeWidth={1.75} />
            <span>Add Item</span>
          </Button>
        </div>
      </Card>

      {/* 6 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="flex items-center justify-between gap-3 transition-shadow hover:shadow-md">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold tracking-tight tabular-nums mt-1" style={{ color: 'var(--text-primary)' }}>
                  {kpi.value}
                </p>
              </div>
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: kpi.soft, color: kpi.accent }}
              >
                <Icon size={19} strokeWidth={1.85} />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Monthly Sales &amp; Collection Overview</h3>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Actual invoiced vs. collected totals from local SQLite
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: 'var(--chart-primary)' }} />
                Invoiced
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: 'var(--chart-secondary)' }} />
                Collected
              </span>
            </div>
          </div>

          {monthly.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-5 flex flex-wrap items-center justify-between gap-4"
              style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--surface-muted)' }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--brand-secondary-soft)', color: 'var(--brand-secondary-text)' }}
                >
                  <TrendingUp size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold">No sales invoices recorded yet</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Monthly revenue and payment bars appear automatically once you issue your first invoice.
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={() => onNavigate('quotations')}>
                Start with a Quotation
              </Button>
            </div>
          ) : (
            <div
              className="grid gap-3 items-end h-44 pt-3 border-b pb-2"
              style={{
                borderColor: 'var(--border-color)',
                gridTemplateColumns: `repeat(${Math.max(1, monthly.length)}, minmax(0, 1fr))`
              }}
            >
              {monthly.map((m) => {
                const invPct = Math.max(6, Math.round((m.invoiced_paise / maxVal) * 100));
                const colPct = Math.max(6, Math.round((m.collected_paise / maxVal) * 100));
                return (
                  <div key={m.month} className="flex flex-col items-center h-full justify-end gap-1.5">
                    <div className="w-full flex items-end justify-center gap-1.5 h-32">
                      <div
                        title={`Invoiced: ${formatINR(m.invoiced_paise)}`}
                        className="w-5 rounded-t-md transition-all"
                        style={{ height: `${invPct}%`, backgroundColor: 'var(--chart-primary)' }}
                      />
                      <div
                        title={`Collected: ${formatINR(m.collected_paise)}`}
                        className="w-5 rounded-t-md transition-all"
                        style={{ height: `${colPct}%`, backgroundColor: 'var(--chart-secondary)' }}
                      />
                    </div>
                    <span className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Payment Collection Ring */}
        <Card className="flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Collection Health</h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Receivables ratio
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--surface-muted)"
                  strokeWidth="10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--chart-secondary)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-lg font-bold tabular-nums">{collectedPct}%</span>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--surface-muted)' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Received</p>
                <p className="font-semibold tabular-nums mt-0.5" style={{ color: 'var(--status-success)' }}>
                  {formatINR(dashboard.sales.total_collected_paise)}
                </p>
              </div>
              <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--surface-muted)' }}>
                <p style={{ color: 'var(--text-secondary)' }}>Outstanding</p>
                <p className="font-semibold tabular-nums mt-0.5" style={{ color: 'var(--status-warning)' }}>
                  {formatINR(dashboard.sales.total_pending_paise)}
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Activity Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Invoices</h3>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-medium flex items-center gap-0.5 cursor-pointer hover:underline"
              style={{ color: 'var(--brand-primary-text)' }}
            >
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_invoices || dashboard.recent_invoices.length === 0 ? (
            <p className="text-xs py-3" style={{ color: 'var(--text-secondary)' }}>No invoices yet.</p>
          ) : (
            <div className="text-xs">
              {dashboard.recent_invoices.map((inv, idx) => (
                <div
                  key={inv.id}
                  className={`py-2.5 flex items-center justify-between gap-2 ${
                    idx < (dashboard.recent_invoices?.length || 0) - 1 ? 'border-b' : ''
                  }`}
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{inv.invoice_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>{inv.customer_name_snapshot}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold tabular-nums">{formatINR(inv.total_paise)}</p>
                    <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Quotations</h3>
            <button
              type="button"
              onClick={() => onNavigate('quotations')}
              className="text-xs font-medium flex items-center gap-0.5 cursor-pointer hover:underline"
              style={{ color: 'var(--brand-primary-text)' }}
            >
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_quotations || dashboard.recent_quotations.length === 0 ? (
            <p className="text-xs py-3" style={{ color: 'var(--text-secondary)' }}>No quotations yet.</p>
          ) : (
            <div className="text-xs">
              {dashboard.recent_quotations.map((q, idx) => (
                <div
                  key={q.id}
                  className={`py-2.5 flex items-center justify-between gap-2 ${
                    idx < (dashboard.recent_quotations?.length || 0) - 1 ? 'border-b' : ''
                  }`}
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{q.quotation_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>{q.customer_name_snapshot}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold tabular-nums">{formatINR(q.total_paise)}</p>
                    <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Payments</h3>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-medium flex items-center gap-0.5 cursor-pointer hover:underline"
              style={{ color: 'var(--brand-primary-text)' }}
            >
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_payments || dashboard.recent_payments.length === 0 ? (
            <p className="text-xs py-3" style={{ color: 'var(--text-secondary)' }}>No payments recorded yet.</p>
          ) : (
            <div className="text-xs">
              {dashboard.recent_payments.map((p, idx) => (
                <div
                  key={p.id}
                  className={`py-2.5 flex items-center justify-between gap-2 ${
                    idx < (dashboard.recent_payments?.length || 0) - 1 ? 'border-b' : ''
                  }`}
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{p.invoice_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      {p.customer_name_snapshot} · {p.payment_date}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold tabular-nums" style={{ color: 'var(--status-success)' }}>
                      {formatINR(p.amount_paise)}
                    </p>
                    <Badge tone="neutral">{p.payment_mode}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
