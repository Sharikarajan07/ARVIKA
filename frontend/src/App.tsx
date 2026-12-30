import { useEffect, useState, type FormEvent } from 'react';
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
  type MeasurementInputDto,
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
import {
  PrintMeasurementSheetModal,
  StandaloneSqftView,
  type StandaloneSheetPrintState
} from './components/StandaloneSqftPage';
import { AuthPage } from './components/AuthPage';
import { ConfirmDialog } from './components/ui/Modal';
import { Card } from './components/ui/Primitives';

type AuthScreen = 'loading' | 'setup' | 'login' | 'app' | 'stopped';

export default function App() {
  const { refreshAuthBranding, refreshPublicBranding } = useTheme();
  const [screen, setScreen] = useState<AuthScreen>('loading');
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [businessName, setBusinessName] = useState('ARVIKA Resin & Design');
  const [user, setUser] = useState<UserInfo | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [confirmShutdown, setConfirmShutdown] = useState(false);
  const [shuttingDown, setShuttingDown] = useState(false);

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
  const [printSheetState, setPrintSheetState] = useState<StandaloneSheetPrintState | null>(null);
  const [sqftQuotationDraft, setSqftQuotationDraft] = useState<{
    measurements: MeasurementInputDto[];
    totalAreaMilliSqft: number;
    rateRupees: string;
    discountRupees: string;
    gstPct: string;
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
    setAuthSubmitting(true);
    try {
      await api.setupAdmin({ username, password, confirmPassword });
      setPassword('');
      setConfirmPassword('');
      setNotice('Administrator account created. Please sign in.');
      setScreen('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setAuthSubmitting(true);
    try {
      const loggedIn = await api.login({ username, password });
      setUser(loggedIn);
      setPassword('');
      setScreen('app');
      await Promise.all([loadAllData(), refreshAuthBranding()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthSubmitting(false);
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

  function handleShutdown() {
    setConfirmShutdown(true);
  }

  async function confirmShutdownNow() {
    setShuttingDown(true);
    try {
      await api.shutdownApp();
      setConfirmShutdown(false);
      setScreen('stopped');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shutdown failed');
    } finally {
      setShuttingDown(false);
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
    return (
      <AuthPage
        mode={screen}
        businessName={businessName}
        username={username}
        password={password}
        confirmPassword={confirmPassword}
        error={error}
        notice={notice}
        submitting={authSubmitting}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onConfirmPasswordChange={setConfirmPassword}
        onSubmit={screen === 'setup' ? handleSetup : handleLogin}
      />
    );
  }

  const gstEnabled = Boolean(business?.gst_enabled && business?.gstin);
  const activeBizName = business?.business_name || businessName;

  return (
    <>
      <div className="no-print min-h-screen flex">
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
            <div
              className="no-print rounded-lg border px-4 py-2.5 text-sm"
              style={{
                backgroundColor: 'var(--status-danger-soft)',
                borderColor: 'var(--status-danger)',
                color: 'var(--status-danger)'
              }}
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              className="no-print rounded-lg border px-4 py-2.5 text-sm"
              style={{
                backgroundColor: 'var(--status-success-soft)',
                borderColor: 'var(--status-success)',
                color: 'var(--status-success)'
              }}
            >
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

          {tab === 'sqft' && (
            <StandaloneSqftView
              gstEnabled={gstEnabled}
              onPrintSheet={(sheet) => setPrintSheetState(sheet)}
              onError={setError}
              onNotice={setNotice}
              onUseInQuotation={async ({ measurements, rateRupees, discountRupees, gstPct }) => {
                setError('');
                try {
                  const res = await api.calculateSqft({ measurements });
                  setSqftQuotationDraft({
                    measurements,
                    totalAreaMilliSqft: res.total_area_milli_sqft,
                    rateRupees,
                    discountRupees,
                    gstPct
                  });
                  setTab('quotations');
                  setNotice(
                    `Transferred ${measurements.length} room(s) from Square Feet Calculator to a new quotation.`
                  );
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to transfer measurements');
                }
              }}
            />
          )}

          {tab === 'quotations' && (
            <QuotationsView
              quotations={quotations}
              customers={customers}
              items={items}
              gstEnabled={gstEnabled}
              initialSqftDraft={sqftQuotationDraft}
              onClearSqftDraft={() => setSqftQuotationDraft(null)}
              onChanged={loadAllData}
              onPrint={async (id) => {
                try {
                  const res = await api.getQuotation(id);
                  setPrintState({
                    kind: 'quotation',
                    doc: res.quotation,
                    items: res.items,
                    measurements: res.measurements,
                    materialEstimates: res.material_estimates
                  });
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to load quotation for printing');
                }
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
                try {
                  const res = await api.getInvoice(id);
                  setPrintState({
                    kind: 'invoice',
                    doc: res.invoice,
                    items: res.items,
                    payments: res.payments
                  });
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to load invoice for printing');
                }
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

      {printSheetState && (
        <PrintMeasurementSheetModal
          sheet={printSheetState}
          business={business}
          onClose={() => setPrintSheetState(null)}
        />
      )}

      <ConfirmDialog
        open={confirmShutdown}
        title="Close ARVIKA?"
        description="This will safely save your data and close the ARVIKA application."
        confirmLabel="Save & Exit"
        danger
        busy={shuttingDown}
        onCancel={() => setConfirmShutdown(false)}
        onConfirm={confirmShutdownNow}
      />
    </>
  );
}
