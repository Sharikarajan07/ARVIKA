import { useEffect, useState, type FormEvent } from 'react';
import {
  api,
  formatINR,
  type BackupEntry,
  type BusinessProfile,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type CategoryRecord,
  type CustomerRecord,
  type DocLineItem,
  type InvoiceRecord,
  type ItemRecord,
  type PaymentRecord,
  type QuotationRecord,
  type SupplierRecord,
  type UnitRecord,
  type UserInfo
} from './api';
import { ItemsView, SuppliersView } from './components/CatalogPages';
import { InvoicesView, PaymentsView, QuotationsView } from './components/DocumentPages';
import { PrintDocumentModal } from './components/PrintDocumentModal';

type AuthScreen = 'loading' | 'setup' | 'login' | 'app' | 'stopped';
type NavTab =
  | 'dashboard'
  | 'customers'
  | 'suppliers'
  | 'items'
  | 'quotations'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'customers', label: 'Customers' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'items', label: 'Products & Services' },
  { id: 'quotations', label: 'Quotations' },
  { id: 'invoices', label: 'Sales Invoices' },
  { id: 'payments', label: 'Payments' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' }
];

export default function App() {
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
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [units, setUnits] = useState<UnitRecord[]>([]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [dashboard, setDashboard] = useState<{
    counts: { customers: number; suppliers: number; items: number; quotations: number; invoices: number };
    sales: { total_sales_paise: number; total_collected_paise: number; total_pending_paise: number; total_gst_paise: number };
  } | null>(null);

  // Customers form
  const [custSearch, setCustSearch] = useState('');
  const [custEditId, setCustEditId] = useState<string | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custGstin, setCustGstin] = useState('');
  const [custStateCode, setCustStateCode] = useState('');

  // Settings (Business profile + Categories/Units + Backups)
  const [bizForm, setBizForm] = useState<Partial<BusinessProfile>>({});
  const [newCatName, setNewCatName] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [backupsDir, setBackupsDir] = useState('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);

  // Reports
  const [reportFrom, setReportFrom] = useState(new Date().toISOString().slice(0, 7) + '-01');
  const [reportTo, setReportTo] = useState(new Date().toISOString().slice(0, 10));
  const [salesReport, setSalesReport] = useState<{
    summary: { invoice_count: number; taxable_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number; total_paise: number; paid_paise: number; balance_paise: number };
    invoices: InvoiceRecord[];
  } | null>(null);

  // Print modal
  const [printState, setPrintState] = useState<{
    kind: 'invoice' | 'quotation';
    doc: InvoiceRecord | QuotationRecord;
    items: DocLineItem[];
    measurements?: CalculatedMeasurementRecord[];
    materialEstimates?: CalculatedMaterialRecord[];
  } | null>(null);

  async function loadAllData() {
    const [bRes, cRes, sRes, catRes, uRes, iRes, qRes, invRes, payRes, dRes, bkpRes] = await Promise.all([
      api.getBusiness(),
      api.listCustomers(custSearch),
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
          await loadAllData();
        } catch {
          setScreen('login');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to connect to local ARVIKA backend');
        setScreen('login');
      }
    })();
  }, []);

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
      await loadAllData();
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

  function resetCustomerForm() {
    setCustEditId(null);
    setCustName('');
    setCustPhone('');
    setCustEmail('');
    setCustAddress('');
    setCustGstin('');
    setCustStateCode('');
  }

  async function handleSaveCustomer(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        customer_name: custName,
        phone: custPhone,
        email: custEmail,
        address: custAddress,
        gstin: custGstin || null,
        state_code: custStateCode || null
      };
      if (custEditId) {
        await api.updateCustomer(custEditId, payload);
        setNotice('Customer updated.');
      } else {
        await api.createCustomer(payload);
        setNotice('Customer added.');
      }
      resetCustomerForm();
      await loadAllData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer');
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
        u ? { ...u, businessName: res.business.business_name, gstEnabled: res.business.gst_enabled, gstin: res.business.gst_enabled ? res.business.gstin : null } : u
      );
      setNotice('Business profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update business profile');
    }
  }

  if (screen === 'loading') {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">Starting ARVIKA...</div>;
  }

  if (screen === 'stopped') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
          <h1 className="text-xl font-semibold">ARVIKA Stopped</h1>
          <p className="text-sm text-slate-600 mt-2">The local backend and SQLite database have been shut down cleanly.</p>
        </div>
      </div>
    );
  }

  if (screen === 'setup' || screen === 'login') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
        <div className="max-w-md w-full space-y-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">ARVIKA</h1>
            <p className="text-xs text-slate-500">{businessName} · Local Business Management</p>
          </div>
          {error && <div className="rounded-md bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-800">{error}</div>}
          {notice && <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">{notice}</div>}
          <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-semibold mb-3">
              {screen === 'setup' ? 'First-Run Administrator Setup' : 'Sign In'}
            </h2>
            <form onSubmit={screen === 'setup' ? handleSetup : handleLogin} className="space-y-3">
              <input required placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              <input required type="password" minLength={screen === 'setup' ? 8 : 1} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              {screen === 'setup' && (
                <input required type="password" minLength={8} placeholder="Confirm Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              )}
              <button type="submit" className="w-full rounded-md bg-blue-600 text-white py-2 text-sm font-medium hover:bg-blue-700">
                {screen === 'setup' ? 'Create Administrator Account' : 'Sign In'}
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  const gstEnabled = Boolean(business?.gst_enabled && business?.gstin);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-56 shrink-0 bg-slate-900 text-slate-100 flex flex-col no-print">
        <div className="px-4 py-4 border-b border-slate-800">
          <h1 className="text-lg font-bold tracking-tight">ARVIKA</h1>
          <p className="text-xs text-slate-400 truncate">{business?.business_name || businessName}</p>
        </div>
        <nav className="flex-1 p-2 space-y-0.5">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError('');
                setNotice('');
              }}
              className={`w-full text-left px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-800 space-y-2">
          <p className="text-xs text-slate-400 px-1 truncate">{user?.username} ({user?.role})</p>
          <button type="button" onClick={handleLogout} className="w-full px-3 py-1.5 text-xs rounded-md bg-slate-800 hover:bg-slate-700">
            Logout
          </button>
          <button type="button" onClick={handleShutdown} className="w-full px-3 py-1.5 text-xs rounded-md bg-rose-700 hover:bg-rose-600">
            Exit ARVIKA
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 overflow-y-auto space-y-4 max-w-6xl">
        <div className="flex items-center justify-between no-print">
          <h2 className="text-lg font-semibold">{NAV_ITEMS.find((n) => n.id === tab)?.label}</h2>
          <p className="text-xs text-slate-500">
            GST: <strong>{gstEnabled ? `Enabled (${business?.gstin})` : 'Disabled'}</strong>
          </p>
        </div>

        {error && <div className="rounded-md bg-rose-50 border border-rose-200 px-4 py-2 text-sm text-rose-800 no-print">{error}</div>}
        {notice && <div className="rounded-md bg-emerald-50 border border-emerald-200 px-4 py-2 text-sm text-emerald-800 no-print">{notice}</div>}

        {tab === 'dashboard' && dashboard && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">Total Sales</p>
                <p className="text-xl font-bold mt-1">{formatINR(dashboard.sales.total_sales_paise)}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">Collected</p>
                <p className="text-xl font-bold text-emerald-700 mt-1">{formatINR(dashboard.sales.total_collected_paise)}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">Balance Due</p>
                <p className="text-xl font-bold text-amber-700 mt-1">{formatINR(dashboard.sales.total_pending_paise)}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs text-slate-500">{gstEnabled ? 'GST Collected' : 'Invoices'}</p>
                <p className="text-xl font-bold mt-1">
                  {gstEnabled ? formatINR(dashboard.sales.total_gst_paise) : dashboard.counts.invoices}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
              {Object.entries(dashboard.counts).map(([k, v]) => (
                <div key={k} className="bg-white border border-slate-200 rounded-lg p-3">
                  <p className="text-xs capitalize text-slate-500">{k}</p>
                  <p className="text-lg font-semibold">{v}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'customers' && (
          <div className="space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-semibold">{custEditId ? 'Edit Customer' : 'Add Customer'}</h3>
                {custEditId && <button type="button" onClick={resetCustomerForm} className="text-xs text-slate-600 hover:underline">Cancel</button>}
              </div>
              <form onSubmit={handleSaveCustomer} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Customer Name *" value={custName} onChange={(e) => setCustName(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Phone" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input type="email" placeholder="Email" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Address" value={custAddress} onChange={(e) => setCustAddress(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
                <div className="flex gap-2">
                  <input placeholder="GSTIN (opt)" value={custGstin} onChange={(e) => setCustGstin(e.target.value)} className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" />
                  <input placeholder="State Code" maxLength={2} value={custStateCode} onChange={(e) => setCustStateCode(e.target.value)} className="w-24 rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div className="md:col-span-3">
                  <button type="submit" className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
                    {custEditId ? 'Update Customer' : 'Add Customer'}
                  </button>
                </div>
              </form>
            </section>
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex justify-between items-center gap-2">
                <h3 className="text-base font-semibold">Customers ({customers.length})</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.listCustomers(custSearch);
                    setCustomers(res.customers);
                  }}
                  className="flex gap-2"
                >
                  <input placeholder="Search..." value={custSearch} onChange={(e) => setCustSearch(e.target.value)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
                  <button type="submit" className="px-3 py-1.5 rounded-md border border-slate-300 text-sm hover:bg-slate-100">Search</button>
                </form>
              </div>
              {customers.length === 0 ? <p className="text-sm text-slate-500">No customers found.</p> : (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Phone</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Address</th><th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100">
                        <td className="py-2 pr-3 font-medium">{c.customer_name}</td>
                        <td className="py-2 pr-3 text-slate-600">{c.phone || '—'}</td>
                        <td className="py-2 pr-3 text-slate-600">{c.email || '—'}</td>
                        <td className="py-2 pr-3 text-slate-600">{c.address || '—'}</td>
                        <td className="py-2 text-right space-x-2">
                          <button type="button" onClick={() => { setCustEditId(c.id); setCustName(c.customer_name); setCustPhone(c.phone || ''); setCustEmail(c.email || ''); setCustAddress(c.address || ''); setCustGstin(c.gstin || ''); setCustStateCode(c.state_code || ''); }} className="text-xs text-blue-600 hover:underline">Edit</button>
                          <button type="button" onClick={async () => { if (!window.confirm(`Delete customer "${c.customer_name}"?`)) return; try { await api.deleteCustomer(c.id); setNotice('Customer deleted.'); await loadAllData(); } catch (err) { setError(err instanceof Error ? err.message : 'Delete failed'); } }} className="text-xs text-rose-600 hover:underline">Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}

        {tab === 'suppliers' && <SuppliersView suppliers={suppliers} onChanged={loadAllData} onError={setError} onNotice={setNotice} />}
        {tab === 'items' && <ItemsView items={items} categories={categories} units={units} gstEnabled={gstEnabled} onChanged={loadAllData} onError={setError} onNotice={setNotice} />}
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
              setPrintState({ kind: 'invoice', doc: res.invoice, items: res.items });
            }}
            onError={setError}
            onNotice={setNotice}
          />
        )}
        {tab === 'payments' && <PaymentsView payments={payments} invoices={invoices} onChanged={loadAllData} onError={setError} onNotice={setNotice} />}

        {tab === 'reports' && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError('');
                try {
                  const res = await api.getSalesReport(reportFrom, reportTo);
                  setSalesReport(res);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to load report');
                }
              }}
              className="flex flex-wrap gap-3 items-end"
            >
              <div>
                <label className="block text-xs text-slate-500 mb-1">From</label>
                <input type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">To</label>
                <input type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
              </div>
              <button type="submit" className="px-4 py-1.5 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
                Run Sales Report
              </button>
            </form>
            {salesReport && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <div className="border border-slate-200 rounded-lg p-3"><p className="text-xs text-slate-500">Invoices</p><p className="font-bold">{salesReport.summary.invoice_count}</p></div>
                  <div className="border border-slate-200 rounded-lg p-3"><p className="text-xs text-slate-500">Total Sales</p><p className="font-bold">{formatINR(salesReport.summary.total_paise)}</p></div>
                  <div className="border border-slate-200 rounded-lg p-3"><p className="text-xs text-slate-500">Collected</p><p className="font-bold text-emerald-700">{formatINR(salesReport.summary.paid_paise)}</p></div>
                  <div className="border border-slate-200 rounded-lg p-3"><p className="text-xs text-slate-500">Pending</p><p className="font-bold text-amber-700">{formatINR(salesReport.summary.balance_paise)}</p></div>
                </div>
                {gstEnabled && (
                  <p className="text-xs text-slate-600">
                    CGST: {formatINR(salesReport.summary.cgst_paise)} · SGST: {formatINR(salesReport.summary.sgst_paise)} · IGST: {formatINR(salesReport.summary.igst_paise)}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        {tab === 'settings' && (
          <div className="space-y-5">
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <h3 className="text-base font-semibold">Business Profile &amp; GST Configuration</h3>
              <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Business Name" value={bizForm.business_name || ''} onChange={(e) => setBizForm((p) => ({ ...p, business_name: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Phone" value={bizForm.phone || ''} onChange={(e) => setBizForm((p) => ({ ...p, phone: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Email" value={bizForm.email || ''} onChange={(e) => setBizForm((p) => ({ ...p, email: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Address Line 1" value={bizForm.address_line1 || ''} onChange={(e) => setBizForm((p) => ({ ...p, address_line1: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
                <input placeholder="State Code (e.g. 33)" maxLength={2} value={bizForm.state_code || ''} onChange={(e) => setBizForm((p) => ({ ...p, state_code: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="City" value={bizForm.city || ''} onChange={(e) => setBizForm((p) => ({ ...p, city: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="State" value={bizForm.state || ''} onChange={(e) => setBizForm((p) => ({ ...p, state: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Pincode" value={bizForm.pincode || ''} onChange={(e) => setBizForm((p) => ({ ...p, pincode: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Invoice Prefix" value={bizForm.invoice_prefix || 'INV'} onChange={(e) => setBizForm((p) => ({ ...p, invoice_prefix: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <input placeholder="Quotation Prefix" value={bizForm.quotation_prefix || 'QTN'} onChange={(e) => setBizForm((p) => ({ ...p, quotation_prefix: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
                <div className="flex items-center gap-2">
                  <input id="gst-toggle" type="checkbox" checked={Boolean(bizForm.gst_enabled)} onChange={(e) => setBizForm((p) => ({ ...p, gst_enabled: e.target.checked }))} />
                  <label htmlFor="gst-toggle" className="text-sm">Enable GST</label>
                </div>
                <input placeholder="GSTIN (required only if GST enabled)" value={bizForm.gstin || ''} onChange={(e) => setBizForm((p) => ({ ...p, gstin: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
                <textarea placeholder="Default Terms & Conditions" value={bizForm.terms_and_conditions || ''} onChange={(e) => setBizForm((p) => ({ ...p, terms_and_conditions: e.target.value }))} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-3" rows={2} />
                <div className="md:col-span-3">
                  <button type="submit" className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">Save Business Profile</button>
                </div>
              </form>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-base font-semibold">Item Categories</h3>
                <form onSubmit={async (e) => { e.preventDefault(); try { await api.createCategory({ name: newCatName }); setNewCatName(''); setNotice('Category added.'); await loadAllData(); } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); } }} className="flex gap-2">
                  <input required placeholder="Category name" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm" />
                  <button type="submit" className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs">Add</button>
                </form>
                <ul className="text-sm divide-y divide-slate-100">
                  {categories.map((c) => (
                    <li key={c.id} className="py-1.5 flex justify-between">
                      <span>{c.name}</span>
                      <button type="button" onClick={async () => { await api.deleteCategory(c.id); await loadAllData(); }} className="text-xs text-rose-600 hover:underline">Delete</button>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                <h3 className="text-base font-semibold">Units</h3>
                <form onSubmit={async (e) => { e.preventDefault(); try { await api.createUnit({ code: newUnitCode, name: newUnitName }); setNewUnitCode(''); setNewUnitName(''); setNotice('Unit added.'); await loadAllData(); } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); } }} className="flex gap-2">
                  <input required placeholder="Code" value={newUnitCode} onChange={(e) => setNewUnitCode(e.target.value)} className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                  <input required placeholder="Name" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                  <button type="submit" className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs">Add</button>
                </form>
                <ul className="text-sm divide-y divide-slate-100 max-h-48 overflow-y-auto">
                  {units.map((u) => (
                    <li key={u.id} className="py-1.5 flex justify-between">
                      <span><strong>{u.code}</strong> — {u.name}</span>
                      <button type="button" onClick={async () => { await api.deleteUnit(u.id); await loadAllData(); }} className="text-xs text-rose-600 hover:underline">Delete</button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-base font-semibold">SQLite Backup &amp; Restore</h3>
                  <p className="text-xs text-slate-500 break-all">{backupsDir}</p>
                </div>
                <button type="button" onClick={async () => { try { const r = await api.createBackup(); setNotice(`Backup created: ${r.backup.filename} (integrity: ${r.backup.integrityCheck})`); await loadAllData(); } catch (err) { setError(err instanceof Error ? err.message : 'Backup failed'); } }} className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700">
                  Create Online Backup
                </button>
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {backups.map((b) => (
                  <li key={b.filename} className="py-2 flex justify-between items-center">
                    <span className="font-mono">{b.filename} ({b.sizeBytes} bytes)</span>
                    <button type="button" onClick={async () => { if (!window.confirm(`Restore ${b.filename}?`)) return; try { const r = await api.restoreBackup(b.filename); setNotice(`Restored ${r.restored.restoredFrom} (integrity: ${r.restored.integrityCheck})`); await loadAllData(); } catch (err) { setError(err instanceof Error ? err.message : 'Restore failed'); } }} className="text-blue-600 hover:underline">
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>

      {printState && (
        <PrintDocumentModal
          kind={printState.kind}
          doc={printState.doc}
          items={printState.items}
          measurements={printState.measurements}
          materialEstimates={printState.materialEstimates}
          business={business}
          onClose={() => setPrintState(null)}
        />
      )}
    </div>
  );
}
