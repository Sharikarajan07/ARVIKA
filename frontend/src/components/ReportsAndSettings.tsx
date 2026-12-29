import { useState, type FormEvent } from 'react';
import { BarChart3, Building2, Database, Palette, Tags } from 'lucide-react';
import {
  api,
  formatINR,
  type BackupEntry,
  type BusinessProfile,
  type CategoryRecord,
  type InvoiceRecord,
  type UnitRecord
} from '../api';
import { LogoUploader } from './branding/LogoUploader';
import { ThemeCustomizer } from './branding/ThemeCustomizer';
import { ThemePreview } from './branding/ThemePreview';
import { ConfirmDialog } from './ui/Modal';
import { Badge, Button, Card, EmptyState, Input, PageHeader } from './ui/Primitives';

export function ReportsView(props: {
  gstEnabled: boolean;
  onError: (msg: string) => void;
}) {
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 7) + '-01');
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<{
    summary: {
      invoice_count: number;
      taxable_paise: number;
      cgst_paise: number;
      sgst_paise: number;
      igst_paise: number;
      total_paise: number;
      paid_paise: number;
      balance_paise: number;
    };
    invoices: InvoiceRecord[];
  } | null>(null);

  async function runReport(e: FormEvent) {
    e.preventDefault();
    props.onError('');
    setLoading(true);
    try {
      const res = await api.getSalesReport(from, to);
      setReport(res);
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to load sales report');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales & Tax Reports"
        subtitle="Generate date-scoped billing summaries, collections, and GST breakdowns from SQLite"
      />

      <Card>
        <form onSubmit={runReport} className="flex flex-wrap gap-3 items-end">
          <div className="w-44">
            <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="w-44">
            <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button type="submit" disabled={loading}>
            <BarChart3 size={15} />
            <span>{loading ? 'Loading...' : 'Generate Sales Report'}</span>
          </Button>
        </form>
      </Card>

      {!report ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={18} />}
            title="Select a date range"
            description="Choose start and end dates above to view taxable sales, collections, pending balances, and GST totals."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Invoices</p>
              <p className="text-xl font-bold tabular-nums mt-1">{report.summary.invoice_count}</p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Total Sales</p>
              <p className="text-xl font-bold tabular-nums mt-1">{formatINR(report.summary.total_paise)}</p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Collected</p>
              <p className="text-xl font-bold tabular-nums mt-1" style={{ color: 'var(--status-success)' }}>
                {formatINR(report.summary.paid_paise)}
              </p>
            </Card>
            <Card>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Outstanding</p>
              <p className="text-xl font-bold tabular-nums mt-1" style={{ color: 'var(--status-warning)' }}>
                {formatINR(report.summary.balance_paise)}
              </p>
            </Card>
          </div>

          {props.gstEnabled && (
            <Card className="flex flex-wrap gap-6 text-sm">
              <span>Taxable: <strong>{formatINR(report.summary.taxable_paise)}</strong></span>
              <span>CGST: <strong>{formatINR(report.summary.cgst_paise)}</strong></span>
              <span>SGST: <strong>{formatINR(report.summary.sgst_paise)}</strong></span>
              <span>IGST: <strong>{formatINR(report.summary.igst_paise)}</strong></span>
            </Card>
          )}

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
                        <td className="py-3 px-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{inv.invoice_date}</td>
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
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SettingsTab>('branding');
  const [newCatName, setNewCatName] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [busyRestore, setBusyRestore] = useState(false);

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Building2 }> = [
    { id: 'branding', label: 'Branding & Appearance', icon: Palette },
    { id: 'profile', label: 'Business Profile & GST', icon: Building2 },
    { id: 'catalog', label: 'Categories & Units', icon: Tags },
    { id: 'backup', label: 'Backup & Restore', icon: Database }
  ];

  async function confirmRestore() {
    if (!restoreTarget) return;
    setBusyRestore(true);
    try {
      const r = await api.restoreBackup(restoreTarget);
      props.onNotice(`Restored ${r.restored.restoredFrom} (integrity: ${r.restored.integrityCheck}).`);
      setRestoreTarget(null);
      await props.onReloadAll();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBusyRestore(false);
    }
  }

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
              <form onSubmit={props.onSaveBusiness} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Input required label="Business Name" value={props.bizForm.business_name || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, business_name: e.target.value }))} />
                <Input label="Phone" value={props.bizForm.phone || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, phone: e.target.value }))} />
                <Input label="Email" value={props.bizForm.email || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, email: e.target.value }))} />
                <div className="md:col-span-2">
                  <Input label="Address Line 1" value={props.bizForm.address_line1 || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, address_line1: e.target.value }))} />
                </div>
                <Input label="State Code (e.g. 33)" maxLength={2} value={props.bizForm.state_code || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, state_code: e.target.value }))} />
                <Input label="City" value={props.bizForm.city || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, city: e.target.value }))} />
                <Input label="State" value={props.bizForm.state || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, state: e.target.value }))} />
                <Input label="Pincode" value={props.bizForm.pincode || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, pincode: e.target.value }))} />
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
                  <Input label="GSTIN (required only when GST enabled)" value={props.bizForm.gstin || ''} onChange={(e) => props.setBizForm((p) => ({ ...p, gstin: e.target.value }))} />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Default Terms &amp; Conditions
                  </label>
                  <textarea
                    rows={2}
                    value={props.bizForm.terms_and_conditions || ''}
                    onChange={(e) => props.setBizForm((p) => ({ ...p, terms_and_conditions: e.target.value }))}
                    className="themed-input w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <Button type="submit">Save Business Profile</Button>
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
                    try {
                      await api.createCategory({ name: newCatName });
                      setNewCatName('');
                      props.onNotice('Category added.');
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Failed');
                    }
                  }}
                  className="flex gap-2"
                >
                  <Input required placeholder="Category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
                  <Button type="submit" size="sm">Add</Button>
                </form>
                <ul className="text-sm divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {props.categories.map((c) => (
                    <li key={c.id} className="py-2 flex justify-between items-center">
                      <span>{c.name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteCategory(c.id);
                          await props.onReloadAll();
                        }}
                        className="text-xs hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="space-y-3">
                <h3 className="text-base font-semibold">Measurement Units</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.createUnit({ code: newUnitCode, name: newUnitName });
                      setNewUnitCode('');
                      setNewUnitName('');
                      props.onNotice('Unit added.');
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Failed');
                    }
                  }}
                  className="flex gap-2"
                >
                  <div className="w-24"><Input required placeholder="Code" value={newUnitCode} onChange={(e) => setNewUnitCode(e.target.value)} /></div>
                  <Input required placeholder="Unit Name" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} />
                  <Button type="submit" size="sm">Add</Button>
                </form>
                <ul className="text-sm divide-y max-h-60 overflow-y-auto" style={{ borderColor: 'var(--border-color)' }}>
                  {props.units.map((u) => (
                    <li key={u.id} className="py-2 flex justify-between items-center">
                      <span><strong>{u.code}</strong> — {u.name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteUnit(u.id);
                          await props.onReloadAll();
                        }}
                        className="text-xs hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        Delete
                      </button>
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
                  onClick={async () => {
                    try {
                      const r = await api.createBackup();
                      props.onNotice(`Backup created: ${r.backup.filename} (integrity: ${r.backup.integrityCheck})`);
                      await props.onReloadAll();
                    } catch (err) {
                      props.onError(err instanceof Error ? err.message : 'Backup failed');
                    }
                  }}
                >
                  Create Online Backup
                </Button>
              </div>
              {props.backups.length === 0 ? (
                <EmptyState title="No backups yet" description="Create an online WAL-safe SQLite backup anytime." />
              ) : (
                <ul className="divide-y text-xs" style={{ borderColor: 'var(--border-color)' }}>
                  {props.backups.map((b) => (
                    <li key={b.filename} className="py-2.5 flex justify-between items-center gap-3">
                      <div>
                        <span className="font-mono font-medium">{b.filename}</span>
                        <span className="ml-2" style={{ color: 'var(--text-secondary)' }}>({b.sizeBytes} bytes)</span>
                      </div>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setRestoreTarget(b.filename)}>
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
        open={Boolean(restoreTarget)}
        title="Restore Database Backup"
        description={`Restore database from "${restoreTarget}"? A verified safety backup of your current database will be created automatically before replacement.`}
        confirmLabel="Restore Backup"
        busy={busyRestore}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
