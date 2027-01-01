import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BarChart3, Building2, Check, Database, Download, Palette, Pencil, Printer, Tags, X } from 'lucide-react';
import {
  api,
  formatINR,
  type BackupEntry,
  type BusinessProfile,
  type CategoryRecord,
  type UnitRecord
} from '../api';
import { csvCell, formatFileSize, getLocalDateString, getLocalMonthStartString } from '../utils/formatters';
import { LogoUploader } from './branding/LogoUploader';
import { ThemeCustomizer } from './branding/ThemeCustomizer';
import { ThemePreview } from './branding/ThemePreview';
import type { ReportPrintState, SalesReportData } from './PrintReportModal';
import { ConfirmDialog } from './ui/Modal';
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader } from './ui/Primitives';

export function ReportsView(props: {
  gstEnabled: boolean;
  onPrintReport: (state: ReportPrintState) => void;
  onError: (msg: string) => void;
}) {
  const [from, setFrom] = useState(getLocalMonthStartString());
  const [to, setTo] = useState(getLocalDateString());
  const [loading, setLoading] = useState(false);
  const [sectionTab, setSectionTab] = useState<'sales' | 'payments' | 'outstanding'>('sales');
  const [report, setReport] = useState<SalesReportData | null>(null);

  const fetchReport = useCallback(
    async (f: string, t: string) => {
      props.onError('');
      setLoading(true);
      try {
        const res = await api.getSalesReport(f, t);
        setReport(res);
      } catch (err) {
        props.onError(err instanceof Error ? err.message : 'Failed to load sales report');
      } finally {
        setLoading(false);
      }
    },
    [props]
  );

  useEffect(() => {
    void fetchReport(from, to);
    // Load initial period report on visit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runReport(e: FormEvent) {
    e.preventDefault();
    await fetchReport(from, to);
  }

  function applyQuickRange(days: number | 'month' | 'all') {
    const end = getLocalDateString();
    let start = getLocalMonthStartString();
    if (days === 'all') {
      start = '2020-01-01';
    } else if (typeof days === 'number') {
      const d = new Date();
      d.setDate(d.getDate() - days);
      start = getLocalDateString(d);
    }
    setFrom(start);
    setTo(end);
    void fetchReport(start, end);
  }

  function exportCsv() {
    if (!report) return;
    const rows: string[] = [];
    if (sectionTab === 'payments') {
      rows.push(['Date', 'Invoice Number', 'Customer', 'Mode', 'Reference', 'Amount (INR)'].map(csvCell).join(','));
      for (const p of report.payments) {
        rows.push(
          [
            p.payment_date,
            p.invoice_number || '',
            p.customer_name_snapshot || '',
            p.payment_mode,
            p.reference_number || '',
            (p.amount_paise / 100).toFixed(2)
          ]
            .map(csvCell)
            .join(',')
        );
      }
    } else {
      const list = sectionTab === 'outstanding' ? report.outstanding_invoices : report.invoices;
      const includeGstCols = sectionTab === 'sales' && props.gstEnabled;
      const header = includeGstCols
        ? [
            'Invoice Number',
            'Date',
            'Customer',
            'Status',
            'Taxable (INR)',
            'CGST (INR)',
            'SGST (INR)',
            'IGST (INR)',
            'Total (INR)',
            'Paid (INR)',
            'Balance Due (INR)'
          ]
        : ['Invoice Number', 'Date', 'Customer', 'Status', 'Total (INR)', 'Paid (INR)', 'Balance Due (INR)'];
      rows.push(header.map(csvCell).join(','));
      for (const inv of list) {
        const baseCols = [
          inv.invoice_number,
          inv.invoice_date,
          inv.customer_name_snapshot,
          inv.status
        ];
        const gstCols = includeGstCols
          ? [
              (inv.taxable_paise / 100).toFixed(2),
              (inv.cgst_paise / 100).toFixed(2),
              (inv.sgst_paise / 100).toFixed(2),
              (inv.igst_paise / 100).toFixed(2)
            ]
          : [];
        const tailCols = [
          (inv.total_paise / 100).toFixed(2),
          (inv.amount_paid_paise / 100).toFixed(2),
          (inv.balance_due_paise / 100).toFixed(2)
        ];
        rows.push([...baseCols, ...gstCols, ...tailCols].map(csvCell).join(','));
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      sectionTab === 'outstanding'
        ? `arvika-outstanding-invoices-as-of-${getLocalDateString()}.csv`
        : `arvika-${sectionTab}-report-${report.from}-to-${report.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalOutstandingPaise =
    report?.outstanding_invoices.reduce((sum, inv) => sum + inv.balance_due_paise, 0) || 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales, Payments & Outstanding Reports"
        subtitle="Generate date-scoped billing summaries, payment collections, receivables, and GST breakdowns from SQLite"
        actions={
          report ? (
            <div className="no-print flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={exportCsv}>
                <Download size={14} />
                <span>Export CSV</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => props.onPrintReport({ report, sectionTab, gstEnabled: props.gstEnabled })}
              >
                <Printer size={14} />
                <span>Print Report</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      <Card className="no-print">
        <form onSubmit={runReport} className="flex flex-wrap gap-3 items-end justify-between">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="w-44">
              <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="w-44">
              <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <Button type="submit" disabled={loading}>
              <BarChart3 size={15} />
              <span>{loading ? 'Loading...' : 'Generate Report'}</span>
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="secondary" size="sm" onClick={() => applyQuickRange('month')}>
              This Month
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyQuickRange(90)}>
              Last 90 Days
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => applyQuickRange('all')}>
              All Time
            </Button>
          </div>
        </form>
      </Card>

      {!report ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={18} />}
            title="Loading report data"
            description="Choose start and end dates above to view taxable sales, collections, pending balances, and GST totals."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Period Invoices</p>
              <p className="text-xl font-bold tabular-nums mt-1">{report.summary.invoice_count}</p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Period Sales</p>
              <p className="text-xl font-bold tabular-nums mt-1">{formatINR(report.summary.total_paise)}</p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Payments Collected ({report.payment_summary.payment_count})
              </p>
              <p className="text-xl font-bold tabular-nums mt-1" style={{ color: 'var(--status-success)' }}>
                {formatINR(report.payment_summary.total_collected_paise)}
              </p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Open Receivables ({report.outstanding_invoices.length})
              </p>
              <p className="text-xl font-bold tabular-nums mt-1" style={{ color: 'var(--status-warning)' }}>
                {formatINR(totalOutstandingPaise)}
              </p>
            </Card>
          </div>

          {props.gstEnabled && (
            <Card className="flex flex-wrap gap-6 text-sm tabular-nums">
              <span>Taxable: <strong>{formatINR(report.summary.taxable_paise)}</strong></span>
              <span>CGST: <strong>{formatINR(report.summary.cgst_paise)}</strong></span>
              <span>SGST: <strong>{formatINR(report.summary.sgst_paise)}</strong></span>
              <span>IGST: <strong>{formatINR(report.summary.igst_paise)}</strong></span>
            </Card>
          )}

          <div className="no-print flex flex-wrap gap-2">
            {(
              [
                { id: 'sales', label: `Sales Invoices (${report.invoices.length})` },
                { id: 'payments', label: `Payments Collected (${report.payments.length})` },
                { id: 'outstanding', label: `Outstanding Invoices (${report.outstanding_invoices.length})` }
              ] as const
            ).map((t) => (
              <Button
                key={t.id}
                type="button"
                size="sm"
                variant={sectionTab === t.id ? 'primary' : 'secondary'}
                onClick={() => setSectionTab(t.id)}
              >
                {t.label}
              </Button>
            ))}
          </div>

          {sectionTab === 'sales' && (
            <Card padding="p-0" className="overflow-hidden">
              <div className="px-5 py-3.5 border-b" style={{ borderColor: 'var(--border-color)' }}>
                <h3 className="text-sm font-semibold">Invoices in Period ({report.invoices.length})</h3>
              </div>
              {report.invoices.length === 0 ? (
                <p className="text-xs p-5" style={{ color: 'var(--text-secondary)' }}>No invoices found in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                        <th className="py-3 px-4 font-semibold">Number</th>
                        <th className="py-3 px-4 font-semibold">Date</th>
                        <th className="py-3 px-4 font-semibold">Customer</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Total</th>
                        <th className="py-3 px-4 font-semibold text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.invoices.map((inv) => (
                        <tr key={inv.id} className="themed-row border-b transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                          <td className="py-3 px-4 font-mono text-xs">{inv.invoice_number}</td>
                          <td className="py-3 px-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{inv.invoice_date}</td>
                          <td className="py-3 px-4 font-medium">{inv.customer_name_snapshot}</td>
                          <td className="py-3 px-4">
                            <Badge tone={inv.status === 'paid' ? 'success' : inv.status === 'partial' ? 'warning' : 'secondary'}>
                              {inv.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(inv.total_paise)}</td>
                          <td className="py-3 px-4 text-right tabular-nums">{formatINR(inv.balance_due_paise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {sectionTab === 'payments' && (
            <Card padding="p-0" className="overflow-hidden">
              <div className="px-5 py-3.5 border-b" style={{ borderColor: 'var(--border-color)' }}>
                <h3 className="text-sm font-semibold">Payments Collected in Period ({report.payments.length})</h3>
              </div>
              {report.payments.length === 0 ? (
                <p className="text-xs p-5" style={{ color: 'var(--text-secondary)' }}>No payments collected in this period.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                        <th className="py-3 px-4 font-semibold">Date</th>
                        <th className="py-3 px-4 font-semibold">Invoice</th>
                        <th className="py-3 px-4 font-semibold">Customer</th>
                        <th className="py-3 px-4 font-semibold">Mode</th>
                        <th className="py-3 px-4 font-semibold">Reference</th>
                        <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.payments.map((p) => (
                        <tr key={p.id} className="themed-row border-b transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                          <td className="py-3 px-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{p.payment_date}</td>
                          <td className="py-3 px-4 font-mono text-xs">{p.invoice_number}</td>
                          <td className="py-3 px-4 font-medium">{p.customer_name_snapshot}</td>
                          <td className="py-3 px-4"><Badge tone="secondary">{p.payment_mode}</Badge></td>
                          <td className="py-3 px-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{p.reference_number || '—'}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums" style={{ color: 'var(--status-success)' }}>
                            {formatINR(p.amount_paise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {sectionTab === 'outstanding' && (
            <Card padding="p-0" className="overflow-hidden">
              <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-color)' }}>
                <h3 className="text-sm font-semibold">All Open / Outstanding Invoices ({report.outstanding_invoices.length})</h3>
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Includes all unpaid &amp; partial invoices regardless of period filter
                </span>
              </div>
              {report.outstanding_invoices.length === 0 ? (
                <p className="text-xs p-5" style={{ color: 'var(--text-secondary)' }}>No unpaid or partial invoices remaining.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                        <th className="py-3 px-4 font-semibold">Number</th>
                        <th className="py-3 px-4 font-semibold">Date</th>
                        <th className="py-3 px-4 font-semibold">Customer</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Invoice Total</th>
                        <th className="py-3 px-4 font-semibold text-right">Paid</th>
                        <th className="py-3 px-4 font-semibold text-right">Balance Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.outstanding_invoices.map((inv) => (
                        <tr key={inv.id} className="themed-row border-b transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                          <td className="py-3 px-4 font-mono text-xs">{inv.invoice_number}</td>
                          <td className="py-3 px-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{inv.invoice_date}</td>
                          <td className="py-3 px-4 font-medium">{inv.customer_name_snapshot}</td>
                          <td className="py-3 px-4">
                            <Badge tone={inv.status === 'partial' ? 'warning' : 'danger'}>{inv.status}</Badge>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">{formatINR(inv.total_paise)}</td>
                          <td className="py-3 px-4 text-right tabular-nums" style={{ color: 'var(--status-success)' }}>
                            {formatINR(inv.amount_paid_paise)}
                          </td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums" style={{ color: 'var(--status-warning)' }}>
                            {formatINR(inv.balance_due_paise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

type SettingsTab = 'branding' | 'profile' | 'catalog' | 'backup';

export function SettingsView(props: {
  bizForm: Partial<BusinessProfile>;
  setBizForm: (updater: (prev: Partial<BusinessProfile>) => Partial<BusinessProfile>) => void;
  onSaveBusiness: (e: FormEvent) => Promise<void>;
  categories: CategoryRecord[];
  units: UnitRecord[];
  backupsDir: string;
  backups: BackupEntry[];
  onReloadAll: () => Promise<void>;
  onRequiresRelogin: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SettingsTab>('branding');
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [editingUnitCode, setEditingUnitCode] = useState('');
  const [editingUnitName, setEditingUnitName] = useState('');
  const [savingBiz, setSavingBiz] = useState(false);
  const [busyCat, setBusyCat] = useState(false);
  const [busyUnit, setBusyUnit] = useState(false);
  const [busyBackup, setBusyBackup] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState('');
  const [busyRestore, setBusyRestore] = useState(false);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryRecord | null>(null);
  const [deleteCatError, setDeleteCatError] = useState('');
  const [deleteUnitTarget, setDeleteUnitTarget] = useState<UnitRecord | null>(null);
  const [deleteUnitError, setDeleteUnitError] = useState('');

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Building2 }> = [
    { id: 'branding', label: 'Branding & Appearance', icon: Palette },
    { id: 'profile', label: 'Business Profile & GST', icon: Building2 },
    { id: 'catalog', label: 'Categories & Units', icon: Tags },
    { id: 'backup', label: 'Backup & Restore', icon: Database }
  ];

  async function confirmRestore() {
    if (!restoreTarget) return;
    setRestoreError('');
    setBusyRestore(true);
    try {
      const r = await api.restoreBackup(restoreTarget);
      const needsRelogin = Boolean(r.requiresRelogin ?? r.restored?.requiresRelogin);
      setRestoreTarget(null);
      if (needsRelogin) {
        await props.onRequiresRelogin();
        return;
      }
      props.onNotice(`Restored ${r.restored.restoredFrom} (integrity: ${r.restored.integrityCheck}).`);
      await props.onReloadAll();
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBusyRestore(false);
    }
  }

  async function saveCategoryEdit(id: string) {
    props.onError('');
    setBusyCat(true);
    try {
      await api.updateCategory(id, { name: editingCatName });
      setEditingCatId(null);
      props.onNotice('Category updated.');
      await props.onReloadAll();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to update category');
    } finally {
      setBusyCat(false);
    }
  }

  async function saveUnitEdit(id: string) {
    props.onError('');
    setBusyUnit(true);
    try {
      await api.updateUnit(id, { code: editingUnitCode, name: editingUnitName });
      setEditingUnitId(null);
      props.onNotice('Unit updated.');
      await props.onReloadAll();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to update unit');
    } finally {
      setBusyUnit(false);
    }
  }

  const gstCheckedWithoutGstin = Boolean(props.bizForm.gst_enabled) && !(props.bizForm.gstin || '').trim();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Manage business branding, GST configuration, catalog units, and local database backups"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card padding="p-2" className="lg:col-span-3 space-y-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left"
                style={
                  active
                    ? { backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }
                    : { color: 'var(--text-primary)', backgroundColor: 'transparent' }
                }
              >
                <Icon size={15} strokeWidth={1.75} className="shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </Card>

        <div className="lg:col-span-9 space-y-5">
          {subTab === 'branding' && (
            <>
              <LogoUploader onSuccess={props.onNotice} onError={props.onError} />
              <ThemeCustomizer onSuccess={props.onNotice} onError={props.onError} />
              <ThemePreview />
            </>
          )}

          {subTab === 'profile' && (
            <Card className="space-y-4">
              <div>
                <h3 className="text-base font-semibold">Business Profile &amp; GST Configuration</h3>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  GST remains disabled while GSTIN is blank. Invoices and A4 prints follow these settings.
                </p>
              </div>
              {gstCheckedWithoutGstin && (
                <Alert tone="warning">
                  GST Billing is enabled, but GSTIN is currently blank. Enter a 15-character GSTIN to activate GST fields on invoices and prints.
                </Alert>
              )}
              <form
                onSubmit={async (e) => {
                  setSavingBiz(true);
                  try {
                    await props.onSaveBusiness(e);
                  } finally {
                    setSavingBiz(false);
                  }
                }}
                className="grid grid-cols-1 md:grid-cols-3 gap-3"
              >
                <Input required label="Business Name" value={props.bizForm.business_name || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, business_name: e.target.value }))} />
                <Input label="Phone" value={props.bizForm.phone || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, phone: e.target.value }))} />
                <Input label="Email" type="email" value={props.bizForm.email || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, email: e.target.value }))} />
                <div className="md:col-span-2">
                  <Input label="Address Line 1" value={props.bizForm.address_line1 || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, address_line1: e.target.value }))} />
                </div>
                <Input label="State Code (e.g. 33)" maxLength={2} value={props.bizForm.state_code || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, state_code: e.target.value }))} />
                <Input label="City" value={props.bizForm.city || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, city: e.target.value }))} />
                <Input label="State" value={props.bizForm.state || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, state: e.target.value }))} />
                <Input label="Pincode" maxLength={6} value={props.bizForm.pincode || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, pincode: e.target.value }))} />
                <Input label="Invoice Prefix" value={props.bizForm.invoice_prefix || 'INV'} onChange={(e) => props.setBizForm((p) => ({ ...p, invoice_prefix: e.target.value }))} />
                <Input label="Quotation Prefix" value={props.bizForm.quotation_prefix || 'QTN'} onChange={(e) => props.setBizForm((p) => ({ ...p, quotation_prefix: e.target.value }))} />
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(props.bizForm.gst_enabled)}
                      onChange={(e) => props.setBizForm((p) => ({ ...p, gst_enabled: e.target.checked }))}
                    />
                    <span>Enable GST Billing</span>
                  </label>
                </div>
                <div className="md:col-span-2">
                  <Input label="GSTIN (required only when GST enabled)" maxLength={15} value={props.bizForm.gstin || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, gstin: e.target.value }))} />
                </div>
                <div className="md:col-span-3">
                  <label htmlFor="biz-terms" className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Default Terms &amp; Conditions
                  </label>
                  <textarea
                    id="biz-terms"
                    rows={2}
                    value={props.bizForm.terms_and_conditions || ''}
                    onChange={(e) => props.setBizForm((p) => ({ ...p, terms_and_conditions: e.target.value }))}
                    className="themed-input w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <Button type="submit" disabled={savingBiz}>{savingBiz ? 'Saving...' : 'Save Business Profile'}</Button>
                </div>
              </form>
            </Card>
          )}

          {subTab === 'catalog' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Card className="space-y-3">
                <h3 className="text-base font-semibold">Item Categories</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    props.onError('');
                    setBusyCat(true);
                    try {
                      await api.createCategory({ name: newCatName });
                      setNewCatName('');
                      props.onNotice('Category added.');
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Failed to add category');
                    } finally {
                      setBusyCat(false);
                    }
                  }}
                  className="flex gap-2"
                >
                  <Input required aria-label="New category name" placeholder="Category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
                  <Button type="submit" size="sm" disabled={busyCat}>{busyCat ? 'Adding...' : 'Add'}</Button>
                </form>
                <ul className="text-sm">
                  {props.categories.map((c, idx) => (
                    <li
                      key={c.id}
                      className={`py-2 flex justify-between items-center gap-2 ${idx < props.categories.length - 1 ? 'border-b' : ''}`}
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      {editingCatId === c.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            aria-label="Edit category name"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="themed-input flex-1 rounded-lg px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyCat}
                            aria-label={`Save category ${c.name}`}
                            onClick={() => void saveCategoryEdit(c.id)}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--status-success)' }}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel category edit"
                            onClick={() => setEditingCatId(null)}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="truncate">{c.name}</span>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              aria-label={`Rename category ${c.name}`}
                              onClick={() => {
                                setEditingCatId(c.id);
                                setEditingCatName(c.name);
                              }}
                              className="inline-flex items-center gap-1 text-xs hover:underline cursor-pointer"
                              style={{ color: 'var(--brand-primary-text)' }}
                            >
                              <Pencil size={12} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteCatError('');
                                setDeleteCatTarget(c);
                              }}
                              className="text-xs hover:underline cursor-pointer"
                              style={{ color: 'var(--status-danger)' }}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="space-y-3">
                <h3 className="text-base font-semibold">Measurement Units</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    props.onError('');
                    setBusyUnit(true);
                    try {
                      await api.createUnit({ code: newUnitCode, name: newUnitName });
                      setNewUnitCode('');
                      setNewUnitName('');
                      props.onNotice('Unit added.');
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Failed to add unit');
                    } finally {
                      setBusyUnit(false);
                    }
                  }}
                  className="flex gap-2"
                >
                  <div className="w-24"><Input required aria-label="New unit code" placeholder="Code" value={newUnitCode} onChange={(e) => setNewUnitCode(e.target.value)} /></div>
                  <Input required aria-label="New unit name" placeholder="Unit Name" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} />
                  <Button type="submit" size="sm" disabled={busyUnit}>{busyUnit ? 'Adding...' : 'Add'}</Button>
                </form>
                <ul className="text-sm max-h-60 overflow-y-auto">
                  {props.units.map((u, idx) => (
                    <li
                      key={u.id}
                      className={`py-2 flex justify-between items-center gap-2 ${idx < props.units.length - 1 ? 'border-b' : ''}`}
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      {editingUnitId === u.id ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            aria-label="Edit unit code"
                            value={editingUnitCode}
                            onChange={(e) => setEditingUnitCode(e.target.value)}
                            className="themed-input w-20 rounded-lg px-2 py-1 text-xs font-mono"
                          />
                          <input
                            aria-label="Edit unit name"
                            value={editingUnitName}
                            onChange={(e) => setEditingUnitName(e.target.value)}
                            className="themed-input flex-1 rounded-lg px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyUnit}
                            aria-label={`Save unit ${u.code}`}
                            onClick={() => void saveUnitEdit(u.id)}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--status-success)' }}
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel unit edit"
                            onClick={() => setEditingUnitId(null)}
                            className="p-1 rounded hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="truncate">
                            <strong>{u.code}</strong> — {u.name}
                          </span>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              aria-label={`Edit unit ${u.code}`}
                              onClick={() => {
                                setEditingUnitId(u.id);
                                setEditingUnitCode(u.code);
                                setEditingUnitName(u.name);
                              }}
                              className="inline-flex items-center gap-1 text-xs hover:underline cursor-pointer"
                              style={{ color: 'var(--brand-primary-text)' }}
                            >
                              <Pencil size={12} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteUnitError('');
                                setDeleteUnitTarget(u);
                              }}
                              className="text-xs hover:underline cursor-pointer"
                              style={{ color: 'var(--status-danger)' }}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )}

          {subTab === 'backup' && (
            <Card className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <h3 className="text-base font-semibold">SQLite Backup &amp; Restore</h3>
                  <p className="text-xs break-all" style={{ color: 'var(--text-secondary)' }}>
                    Includes all business records, logo, and theme branding settings · {props.backupsDir}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyBackup}
                  onClick={async () => {
                    props.onError('');
                    setBusyBackup(true);
                    try {
                      const r = await api.createBackup();
                      props.onNotice(`Backup created: ${r.backup.filename} (integrity: ${r.backup.integrityCheck})`);
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Backup failed');
                    } finally {
                      setBusyBackup(false);
                    }
                  }}
                >
                  {busyBackup ? 'Creating Backup...' : 'Create Online Backup'}
                </Button>
              </div>
              {props.backups.length === 0 ? (
                <EmptyState
                  icon={<Database size={18} />}
                  title="No backups yet"
                  description="Create an online WAL-safe SQLite backup anytime. Each backup preserves your customers, catalog, quotations, invoices, payments, logo, and theme settings."
                />
              ) : (
                <ul className="text-xs">
                  {props.backups.map((b, idx) => (
                    <li
                      key={b.filename}
                      className={`py-2.5 flex flex-wrap justify-between items-center gap-3 ${
                        idx < props.backups.length - 1 ? 'border-b' : ''
                      }`}
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-medium truncate">{b.filename}</p>
                        <p className="mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatFileSize(b.sizeBytes)} · Created {b.createdAt}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setRestoreError('');
                          setRestoreTarget(b.filename);
                        }}
                      >
                        Restore
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        title="Delete Category"
        description={`Delete category "${deleteCatTarget?.name}"? Categories actively referenced by catalog products or services cannot be deleted until reassigned.`}
        confirmLabel="Delete Category"
        danger
        busy={busyCat}
        error={deleteCatError}
        onCancel={() => {
          setDeleteCatError('');
          setDeleteCatTarget(null);
        }}
        onConfirm={async () => {
          if (!deleteCatTarget) return;
          setDeleteCatError('');
          setBusyCat(true);
          try {
            await api.deleteCategory(deleteCatTarget.id);
            props.onNotice(`Deleted category "${deleteCatTarget.name}".`);
            setDeleteCatTarget(null);
            await props.onReloadAll();
          } catch (err) {
            setDeleteCatError(err instanceof Error ? err.message : 'Failed to delete category');
          } finally {
            setBusyCat(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteUnitTarget)}
        title="Delete Measurement Unit"
        description={`Delete unit "${deleteUnitTarget?.code} — ${deleteUnitTarget?.name}"? Units actively referenced by catalog items cannot be deleted until reassigned.`}
        confirmLabel="Delete Unit"
        danger
        busy={busyUnit}
        error={deleteUnitError}
        onCancel={() => {
          setDeleteUnitError('');
          setDeleteUnitTarget(null);
        }}
        onConfirm={async () => {
          if (!deleteUnitTarget) return;
          setDeleteUnitError('');
          setBusyUnit(true);
          try {
            await api.deleteUnit(deleteUnitTarget.id);
            props.onNotice(`Deleted unit "${deleteUnitTarget.code}".`);
            setDeleteUnitTarget(null);
            await props.onReloadAll();
          } catch (err) {
            setDeleteUnitError(err instanceof Error ? err.message : 'Failed to delete unit');
          } finally {
            setBusyUnit(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore Database Backup"
        description={`Restore database from "${restoreTarget}"? A verified safety backup of your current database will be created automatically before replacement.`}
        confirmLabel="Restore Backup"
        busy={busyRestore}
        error={restoreError}
        onCancel={() => {
          setRestoreError('');
          setRestoreTarget(null);
        }}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
