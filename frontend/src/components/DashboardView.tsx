import {
  ArrowUpRight,
  Clock,
  CreditCard,
  FilePlus2,
  FileText,
  IndianRupee,
  PackagePlus,
  Receipt,
  UserPlus,
  Users
} from 'lucide-react';
import { formatINR, type DashboardResponse } from '../api';
import { useTheme } from '../contexts/ThemeContext';
import type { NavTab } from './layout/AppSidebar';
import { Badge, Button, Card, EmptyState } from './ui/Primitives';

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'brand' | 'neutral' {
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
      return 'brand';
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
      <Card>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Loading dashboard metrics...</p>
      </Card>
    );
  }

  const kpis = [
    { label: 'Total Sales', value: formatINR(dashboard.sales.total_sales_paise), icon: IndianRupee, accent: 'var(--brand-primary)', soft: 'var(--brand-primary-soft)' },
    { label: 'Total Invoices', value: String(dashboard.counts.invoices), icon: Receipt, accent: 'var(--brand-secondary)', soft: 'var(--brand-secondary-soft)' },
    { label: 'Amount Received', value: formatINR(dashboard.sales.total_collected_paise), icon: CreditCard, accent: 'var(--status-success)', soft: 'var(--status-success-soft)' },
    { label: 'Outstanding Amount', value: formatINR(dashboard.sales.total_pending_paise), icon: Clock, accent: 'var(--status-warning)', soft: 'var(--status-warning-soft)' },
    { label: 'Total Customers', value: String(dashboard.counts.customers), icon: Users, accent: 'var(--brand-secondary)', soft: 'var(--brand-secondary-soft)' },
    { label: 'Pending Quotations', value: String(dashboard.counts.pending_quotations ?? dashboard.counts.quotations), icon: FileText, accent: 'var(--brand-primary)', soft: 'var(--brand-primary-soft)' }
  ];

  const monthly = dashboard.monthly_revenue || [];
  const maxVal = Math.max(1, ...monthly.map((m) => Math.max(m.invoiced_paise, m.collected_paise)));

  return (
    <div className="space-y-6">
      {/* Brand Welcome & Quick Actions */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {logoUrl ? (
            <div className="w-12 h-12 rounded-xl border bg-white p-1.5 flex items-center justify-center shrink-0" style={{ borderColor: 'var(--border-color)' }}>
              <img src={logoUrl} alt={businessName} className="max-w-full max-h-full object-contain" />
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
            <h2 className="text-base font-semibold">{businessName}</h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Offline-first SQLite workspace · {dashboard.counts.items} items · {dashboard.counts.suppliers} suppliers
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onNavigate('quotations')}>
            <FilePlus2 size={14} strokeWidth={1.75} />
            <span>Create Quotation</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('invoices')}>
            <Receipt size={14} strokeWidth={1.75} />
            <span>Create Invoice</span>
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
            <Card key={kpi.label} className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {kpi.label}
                </p>
                <p className="text-2xl font-bold tracking-tight mt-1.5" style={{ color: 'var(--text-primary)' }}>
                  {kpi.value}
                </p>
              </div>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: kpi.soft, color: kpi.accent }}
              >
                <Icon size={18} strokeWidth={1.85} />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Revenue Chart + Collection Ratio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Monthly Sales &amp; Collection Overview</h3>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Actual invoiced vs. collected totals from SQLite
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: 'var(--chart-primary)' }} />
                Invoiced
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: 'var(--chart-secondary)' }} />
                Collected
              </span>
            </div>
          </div>

          {monthly.length === 0 ? (
            <EmptyState
              title="No invoice activity yet"
              description="Create your first sales invoice or convert a quotation to see monthly revenue trends."
            />
          ) : (
            <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4">
              {monthly.map((m) => {
                const invPct = Math.max(4, Math.round((m.invoiced_paise / maxVal) * 100));
                const colPct = Math.max(4, Math.round((m.collected_paise / maxVal) * 100));
                return (
                  <div key={m.month} className="flex flex-col items-center h-full justify-end gap-1.5">
                    <div className="w-full flex items-end justify-center gap-1.5 h-32">
                      <div
                        title={`Invoiced: ${formatINR(m.invoiced_paise)}`}
                        className="w-4 rounded-t transition-all"
                        style={{ height: `${invPct}%`, backgroundColor: 'var(--chart-primary)' }}
                      />
                      <div
                        title={`Collected: ${formatINR(m.collected_paise)}`}
                        className="w-4 rounded-t transition-all"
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

        <Card className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Payment Collection Status</h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Receivables breakdown
            </p>
          </div>
          {(() => {
            const total = dashboard.sales.total_sales_paise;
            const pct = total > 0 ? Math.round((dashboard.sales.total_collected_paise / total) * 100) : 0;
            return (
              <div className="space-y-3">
                <div className="flex items-end justify-between">
                  <span className="text-3xl font-bold">{pct}%</span>
                  <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>Collected</span>
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-muted)' }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--chart-secondary)' }} />
                </div>
                <div className="space-y-1.5 pt-2 text-xs">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>Received</span>
                    <span className="font-semibold" style={{ color: 'var(--status-success)' }}>
                      {formatINR(dashboard.sales.total_collected_paise)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>Outstanding</span>
                    <span className="font-semibold" style={{ color: 'var(--status-warning)' }}>
                      {formatINR(dashboard.sales.total_pending_paise)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </Card>
      </div>

      {/* Recent Activity Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Invoices</h3>
            <button type="button" onClick={() => onNavigate('invoices')} className="text-xs font-medium flex items-center gap-0.5 cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
              View <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_invoices || dashboard.recent_invoices.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>No invoices yet.</p>
          ) : (
            <div className="divide-y text-xs" style={{ borderColor: 'var(--border-color)' }}>
              {dashboard.recent_invoices.map((inv) => (
                <div key={inv.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{inv.invoice_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>{inv.customer_name_snapshot}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold">{formatINR(inv.total_paise)}</p>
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
            <button type="button" onClick={() => onNavigate('quotations')} className="text-xs font-medium flex items-center gap-0.5 cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
              View <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_quotations || dashboard.recent_quotations.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>No quotations yet.</p>
          ) : (
            <div className="divide-y text-xs" style={{ borderColor: 'var(--border-color)' }}>
              {dashboard.recent_quotations.map((q) => (
                <div key={q.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{q.quotation_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>{q.customer_name_snapshot}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold">{formatINR(q.total_paise)}</p>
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
            <button type="button" onClick={() => onNavigate('payments')} className="text-xs font-medium flex items-center gap-0.5 cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
              View <ArrowUpRight size={12} />
            </button>
          </div>
          {!dashboard.recent_payments || dashboard.recent_payments.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>No payments recorded yet.</p>
          ) : (
            <div className="divide-y text-xs" style={{ borderColor: 'var(--border-color)' }}>
              {dashboard.recent_payments.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono font-medium truncate">{p.invoice_number}</p>
                    <p className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      {p.customer_name_snapshot} · {p.payment_date}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold" style={{ color: 'var(--status-success)' }}>{formatINR(p.amount_paise)}</p>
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
