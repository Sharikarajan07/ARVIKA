import { useEffect, useState, type FormEvent } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  api,
  type BackupEntry,
  type BusinessProfile,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type CategoryRecord,
  type CustomerRecord,
  type DashboardResponse,
  type DocLineItem,
  type InvoiceRecord,
  type ItemRecord,
  type PaymentRecord,
  type QuotationRecord,
  type SupplierRecord,
  type UnitRecord,
  type UserInfo
} from './api';
import { useTheme } from './contexts/ThemeContext';
import { AppHeader } from './components/layout/AppHeader';
import { AppSidebar, type NavTab } from './components/layout/AppSidebar';
import { CustomersView, ItemsView, SuppliersView } from './components/CatalogPages';
import { DashboardView } from './components/DashboardView';
import { InvoicesView, PaymentsView, QuotationsView } from './components/DocumentPages';
import { PrintDocumentModal } from './components/PrintDocumentModal';
import { ReportsView, SettingsView } from './components/ReportsAndSettings';
import { Button, Card, Input } from './components/ui/Primitives';

type AuthScreen = 'loading' | 'setup' | 'login' | 'app' | 'stopped';

export default function App() {
  const { refreshAuthBranding, refreshPublicBranding, themeMode, toggleThemeMode, getLogoUrl } = useTheme();
  const [screen, setScreen] = useState<AuthScreen>('loading');
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [businessName, setBusinessName] = useState('ARVIKA Resin & Design');
  const [user, setUser] = useState<UserInfo | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Auth forms
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Data state
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [bizForm, setBizForm] = useState<Partial<BusinessProfile>>({});
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [backupsDir, setBackupsDir] = useState('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);

  // Print modal
  const [printState, setPrintState] = useState<{
    kind: 'invoice' | 'quotation';
    doc: InvoiceRecord | QuotationRecord;
    items: DocLineItem[];
    payments?: PaymentRecord[];
    measurements?: CalculatedMeasurementRecord[];
    materialEstimates?: CalculatedMaterialRecord[];
  } | null>(null);

  async function loadAllData() {
    const [bRes, cRes, sRes, catRes, uRes, iRes, qRes, invRes, payRes, dRes, bkpRes] = await Promise.all([
      api.getBusiness(),
      api.listCustomers(),
      api.listSuppliers(),
      api.listCategories(),
      api.listUnits(),
      api.listItems(),
      api.listQuotations(),
      api.listInvoices(),
      api.listPayments(),
      api.getDashboard(),
      api.listBackups()
    ]);
    setBusiness(bRes.business);
    setBizForm(bRes.business);
    setCustomers(cRes.customers);
    setSuppliers(sRes.suppliers);
    setCategories(catRes.categories);
    setUnits(uRes.units);
    setItems(iRes.items);
    setQuotations(qRes.quotations);
    setInvoices(invRes.invoices);
    setPayments(payRes.payments);
    setDashboard(dRes);
    setBackupsDir(bkpRes.backupsDir);
    setBackups(bkpRes.backups);
  }

  async function reloadCustomers(query = '') {
    const res = await api.listCustomers(query);
    setCustomers(res.customers);
    const dRes = await api.getDashboard();
    setDashboard(dRes);
  }

  useEffect(() => {
    (async () => {
      try {
        const status = await api.getSetupStatus();
        setBusinessName(status.businessName);
        if (status.setupRequired) {
          setScreen('setup');
          return;
        }
        try {
          const me = await api.me();
          setUser(me);
          setScreen('app');
          await Promise.all([loadAllData(), refreshAuthBranding()]);
        } catch {
          setScreen('login');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to connect to local ARVIKA backend');
        setScreen('login');
      }
    })();
  }, [refreshAuthBranding]);

  async function handleSetup(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.setupAdmin({ username, password, confirmPassword });
      setPassword('');
      setConfirmPassword('');
      setNotice('Administrator account created. Please sign in.');
      setScreen('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed');
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const loggedIn = await api.login({ username, password });
      setUser(loggedIn);
      setPassword('');
      setScreen('app');
      await Promise.all([loadAllData(), refreshAuthBranding()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  async function handleLogout() {
    setError('');
    setNotice('');
    try {
      await api.logout();
    } finally {
      setUser(null);
      setScreen('login');
      await refreshPublicBranding();
    }
  }

  async function handleShutdown() {
    if (!window.confirm('Shut down ARVIKA backend and close database connections?')) return;
    try {
      await api.shutdownApp();
      setScreen('stopped');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shutdown failed');
    }
  }

  async function handleSaveBusiness(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.updateBusiness(bizForm);
      setBusiness(res.business);
      setBizForm(res.business);
      setUser((u) =>
        u
          ? {
              ...u,
              businessName: res.business.business_name,
              gstEnabled: res.business.gst_enabled,
              gstin: res.business.gst_enabled ? res.business.gstin : null
            }
          : u
      );
      setNotice('Business profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update business profile');
    }
  }

  if (screen === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--text-secondary)' }}>
        Starting ARVIKA...
      </div>
    );
  }

  if (screen === 'stopped') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center space-y-2">
          <h1 className="text-xl font-semibold">ARVIKA Stopped</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            The local backend and SQLite database have been shut down cleanly. You may close this browser tab.
          </p>
        </Card>
      </div>
    );
  }

  if (screen === 'setup' || screen === 'login') {
    const logoUrl = getLogoUrl();
    return (
      <div className="min-h-screen flex flex-col justify-center items-center p-4 relative">
        <button
          type="button"
          onClick={() => toggleThemeMode(false)}
          title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          className="absolute top-4 right-4 p-2 rounded-lg border cursor-pointer"
          style={{
            backgroundColor: 'var(--surface-background)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)'
          }}
        >
          {themeMode === 'light' ? <Moon size={16} /> : <Sun size={16} />}
        </button>

        <div className="max-w-md w-full space-y-5">
          <div className="flex flex-col items-center text-center gap-2">
            {logoUrl ? (
              <div className="w-16 h-16 rounded-2xl border bg-white p-1.5 flex items-center justify-center shadow-xs" style={{ borderColor: 'var(--border-color)' }}>
                <img src={logoUrl} alt={businessName} className="max-w-full max-h-full object-contain" />
              </div>
            ) : (
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-xl shadow-xs"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
              >
                A
              </div>
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight">ARVIKA</h1>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {businessName} · Local Business Management
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-600">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-sm text-emerald-700">
              {notice}
            </div>
          )}

          <Card>
            <h2 className="text-base font-semibold mb-4">
              {screen === 'setup' ? 'First-Run Administrator Setup' : 'Sign In to Workspace'}
            </h2>
            <form onSubmit={screen === 'setup' ? handleSetup : handleLogin} className="space-y-3">
              <Input required label="Username" placeholder="admin" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Input required label="Password" type="password" minLength={screen === 'setup' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} />
              {screen === 'setup' && (
                <Input required label="Confirm Password" type="password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              )}
              <Button type="submit" className="w-full mt-2">
                {screen === 'setup' ? 'Create Administrator Account' : 'Sign In'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    );
  }

  const gstEnabled = Boolean(business?.gst_enabled && business?.gstin);
  const activeBizName = business?.business_name || businessName;

  return (
    <div className="min-h-screen flex">
      <AppSidebar
        activeTab={tab}
        onSelectTab={(next) => {
          setTab(next);
          setError('');
          setNotice('');
        }}
        businessName={activeBizName}
        user={user}
        onLogout={handleLogout}
        onShutdown={handleShutdown}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <AppHeader
          activeTab={tab}
          businessName={activeBizName}
          gstEnabled={gstEnabled}
          gstin={business?.gstin || null}
          user={user}
          onOpenSettings={() => setTab('settings')}
        />

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-5">
          {error && (
            <div className="no-print rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-sm text-rose-600">
              {error}
            </div>
          )}
          {notice && (
            <div className="no-print rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-700">
              {notice}
            </div>
          )}

          {tab === 'dashboard' && (
            <DashboardView
              dashboard={dashboard}
              businessName={activeBizName}
              gstEnabled={gstEnabled}
              onNavigate={setTab}
            />
          )}

          {tab === 'customers' && (
            <CustomersView
              customers={customers}
              onReload={reloadCustomers}
              onError={setError}
              onNotice={setNotice}
            />
          )}

          {tab === 'suppliers' && (
            <SuppliersView suppliers={suppliers} onChanged={loadAllData} onError={setError} onNotice={setNotice} />
          )}

          {tab === 'items' && (
            <ItemsView
              items={items}
              categories={categories}
              units={units}
              gstEnabled={gstEnabled}
              onChanged={loadAllData}
              onError={setError}
              onNotice={setNotice}
            />
          )}

          {tab === 'quotations' && (
            <QuotationsView
              quotations={quotations}
              customers={customers}
              items={items}
              gstEnabled={gstEnabled}
              onChanged={loadAllData}
              onPrint={async (id) => {
                const res = await api.getQuotation(id);
                setPrintState({
                  kind: 'quotation',
                  doc: res.quotation,
                  items: res.items,
                  measurements: res.measurements,
                  materialEstimates: res.material_estimates
                });
              }}
              onError={setError}
              onNotice={setNotice}
            />
          )}

          {tab === 'invoices' && (
            <InvoicesView
              invoices={invoices}
              customers={customers}
              items={items}
              gstEnabled={gstEnabled}
              onChanged={loadAllData}
              onPrint={async (id) => {
                const res = await api.getInvoice(id);
                setPrintState({
                  kind: 'invoice',
                  doc: res.invoice,
                  items: res.items,
                  payments: res.payments
                });
              }}
              onError={setError}
              onNotice={setNotice}
            />
          )}

          {tab === 'payments' && (
            <PaymentsView
              payments={payments}
              invoices={invoices}
              onChanged={loadAllData}
              onError={setError}
              onNotice={setNotice}
            />
          )}

          {tab === 'reports' && <ReportsView gstEnabled={gstEnabled} onError={setError} />}

          {tab === 'settings' && (
            <SettingsView
              bizForm={bizForm}
              setBizForm={setBizForm}
              onSaveBusiness={handleSaveBusiness}
              categories={categories}
              units={units}
              backupsDir={backupsDir}
              backups={backups}
              onReloadAll={loadAllData}
              onError={setError}
              onNotice={setNotice}
            />
          )}
        </main>
      </div>

      {printState && (
        <PrintDocumentModal
          kind={printState.kind}
          doc={printState.doc}
          items={printState.items}
          payments={printState.payments}
          measurements={printState.measurements}
          materialEstimates={printState.materialEstimates}
          business={business}
          onClose={() => setPrintState(null)}
        />
      )}
    </div>
  );
}
