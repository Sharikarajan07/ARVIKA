import { useEffect, useState, type FormEvent } from 'react';
import { api, type BackupEntry, type CustomerRecord, type UserInfo } from './api';

type Screen = 'loading' | 'setup' | 'login' | 'dashboard' | 'stopped';

export default function App() {
  const [screen, setScreen] = useState<Screen>('loading');
  const [businessName, setBusinessName] = useState('ARVIKA Resin & Design');
  const [user, setUser] = useState<UserInfo | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Auth / Setup forms
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Customer state
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custAddress, setCustAddress] = useState('');

  // Backup state
  const [backupsDir, setBackupsDir] = useState('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);

  async function loadDashboardData(query = '') {
    const [custRes, bkpRes] = await Promise.all([api.listCustomers(query), api.listBackups()]);
    setCustomers(custRes.customers);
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
          setScreen('dashboard');
          await loadDashboardData();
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
      setScreen('dashboard');
      await loadDashboardData();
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
      setCustomers([]);
      setScreen('login');
    }
  }

  async function handleShutdown() {
    if (!window.confirm('Shut down ARVIKA backend and close database connections?')) return;
    setError('');
    try {
      await api.shutdownApp();
      setScreen('stopped');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shutdown failed');
    }
  }

  function resetCustomerForm() {
    setEditingId(null);
    setCustName('');
    setCustPhone('');
    setCustEmail('');
    setCustAddress('');
  }

  async function handleSaveCustomer(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        customer_name: custName,
        phone: custPhone,
        email: custEmail,
        address: custAddress
      };
      if (editingId) {
        await api.updateCustomer(editingId, payload);
        setNotice('Customer updated.');
      } else {
        await api.createCustomer(payload);
        setNotice('Customer added.');
      }
      resetCustomerForm();
      await loadDashboardData(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer');
    }
  }

  function startEdit(c: CustomerRecord) {
    setEditingId(c.id);
    setCustName(c.customer_name);
    setCustPhone(c.phone || '');
    setCustEmail(c.email || '');
    setCustAddress(c.address || '');
  }

  async function handleDeleteCustomer(c: CustomerRecord) {
    if (!window.confirm(`Delete test customer "${c.customer_name}"?`)) return;
    setError('');
    setNotice('');
    try {
      await api.deleteCustomer(c.id);
      if (editingId === c.id) resetCustomerForm();
      setNotice('Customer deleted.');
      await loadDashboardData(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete customer');
    }
  }

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await api.listCustomers(search);
      setCustomers(res.customers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    }
  }

  async function handleCreateBackup() {
    setError('');
    setNotice('');
    try {
      const res = await api.createBackup();
      setNotice(`Backup created: ${res.backup.filename} (${res.backup.sizeBytes} bytes, integrity: ${res.backup.integrityCheck})`);
      await loadDashboardData(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed');
    }
  }

  async function handleRestoreBackup(filename: string) {
    if (!window.confirm(`Restore database from "${filename}"? A safety backup of the current database will be created first.`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await api.restoreBackup(filename);
      setNotice(
        `Restored from ${res.restored.restoredFrom}. Integrity: ${res.restored.integrityCheck}. Customers: ${res.restored.customerCount}.`
      );
      await loadDashboardData(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    }
  }

  if (screen === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-600 text-sm">Starting ARVIKA...</p>
      </div>
    );
  }

  if (screen === 'stopped') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 shadow-sm text-center">
          <h1 className="text-xl font-semibold text-slate-900">ARVIKA Stopped</h1>
          <p className="text-sm text-slate-600 mt-2">
            The local backend and SQLite database have been shut down cleanly. You may close this browser tab.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">ARVIKA</h1>
            <p className="text-xs text-slate-500">
              {user?.businessName || businessName} · Local Phase 0 Foundation
              {user && user.gstEnabled && user.gstin ? ` · GSTIN: ${user.gstin}` : ''}
            </p>
          </div>
          {user && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600 mr-2">
                {user.username} ({user.role})
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-100"
              >
                Logout
              </button>
              <button
                type="button"
                onClick={handleShutdown}
                className="px-3 py-1.5 text-xs font-medium rounded-md bg-rose-600 text-white hover:bg-rose-700"
              >
                Exit ARVIKA
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {error && (
          <div className="rounded-md bg-rose-50 border border-rose-200 px-4 py-2.5 text-sm text-rose-800">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-md bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        {screen === 'setup' && (
          <section className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">First-Run Administrator Setup</h2>
            <p className="text-xs text-slate-500 mt-1">
              Create the local administrator account for <strong>{businessName}</strong>. No default password exists.
            </p>
            <form onSubmit={handleSetup} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  placeholder="admin"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-md bg-blue-600 text-white py-2 text-sm font-medium hover:bg-blue-700"
              >
                Create Administrator Account
              </button>
            </form>
          </section>
        )}

        {screen === 'login' && (
          <section className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Sign In to ARVIKA</h2>
            <p className="text-xs text-slate-500 mt-1">Local offline authentication via Node.js &amp; SQLite.</p>
            <form onSubmit={handleLogin} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-md bg-blue-600 text-white py-2 text-sm font-medium hover:bg-blue-700"
              >
                Sign In
              </button>
            </form>
          </section>
        )}

        {screen === 'dashboard' && user && (
          <>
            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Phase 0 Dashboard Placeholder</h2>
              <p className="text-xs text-slate-600 mt-1">
                Active business: <strong>{user.businessName}</strong> · GST status:{' '}
                <strong>{user.gstEnabled ? 'Enabled' : 'Disabled (not yet registered)'}</strong> · Storage: Local SQLite
              </p>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  {editingId ? 'Edit Test Customer' : 'Add Test Customer'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetCustomerForm}
                    className="text-xs text-slate-600 hover:underline"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveCustomer} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Customer Name *"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Phone"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="Address"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                  >
                    {editingId ? 'Update Customer' : 'Add Customer'}
                  </button>
                </div>
              </form>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">Customers ({customers.length})</h2>
                <form onSubmit={handleSearch} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Search name, phone, email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-sm hover:bg-slate-100"
                  >
                    Search
                  </button>
                </form>
              </div>
              {customers.length === 0 ? (
                <p className="text-sm text-slate-500">No customers found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Phone</th>
                        <th className="py-2 pr-3">Email</th>
                        <th className="py-2 pr-3">Address</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customers.map((c) => (
                        <tr key={c.id} className="border-b border-slate-100">
                          <td className="py-2 pr-3 font-medium">{c.customer_name}</td>
                          <td className="py-2 pr-3 text-slate-600">{c.phone || '—'}</td>
                          <td className="py-2 pr-3 text-slate-600">{c.email || '—'}</td>
                          <td className="py-2 pr-3 text-slate-600">{c.address || '—'}</td>
                          <td className="py-2 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => startEdit(c)}
                              className="text-xs text-blue-600 hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomer(c)}
                              className="text-xs text-rose-600 hover:underline"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">SQLite Backup &amp; Restore</h2>
                  <p className="text-xs text-slate-500 break-all">Directory: {backupsDir || '—'}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                >
                  Create Online Backup
                </button>
              </div>
              {backups.length === 0 ? (
                <p className="text-sm text-slate-500">No backups created yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {backups.map((b) => (
                    <li key={b.filename} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-mono text-xs">{b.filename}</span>
                        <span className="ml-2 text-xs text-slate-500">({b.sizeBytes} bytes)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreBackup(b.filename)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
