export interface UserInfo {
  id: string;
  username: string;
  role: string;
  businessName: string;
  gstEnabled: boolean;
  gstin: string | null;
}

export interface CustomerRecord {
  id: string;
  customer_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
}

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

let csrfToken = '';

export function setCsrfToken(token: string) {
  csrfToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined)
  };
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const res = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin'
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getSetupStatus: () => request<{ setupRequired: boolean; businessName: string }>('/api/setup/status'),
  setupAdmin: (payload: { username: string; password: string; confirmPassword: string }) =>
    request<{ user: UserInfo }>('/api/setup/admin', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  login: async (payload: { username: string; password: string }) => {
    const res = await request<{ user: UserInfo; csrfToken: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    setCsrfToken(res.csrfToken);
    return res.user;
  },
  logout: async () => {
    await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setCsrfToken('');
  },
  me: async () => {
    const res = await request<{ user: UserInfo; csrfToken: string }>('/api/auth/me');
    setCsrfToken(res.csrfToken);
    return res.user;
  },
  listCustomers: (query = '') => {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request<{ customers: CustomerRecord[] }>(`/api/customers${qs}`);
  },
  createCustomer: (payload: { customer_name: string; phone?: string; email?: string; address?: string }) =>
    request<{ customer: CustomerRecord }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateCustomer: (
    id: string,
    payload: { customer_name: string; phone?: string; email?: string; address?: string }
  ) =>
    request<{ customer: CustomerRecord }>(`/api/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteCustomer: (id: string) =>
    request<{ ok: boolean }>(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listBackups: () => request<{ backupsDir: string; backups: BackupEntry[] }>('/api/backup/list'),
  createBackup: () =>
    request<{ backup: { filename: string; filePath: string; sizeBytes: number; integrityCheck: string } }>(
      '/api/backup',
      { method: 'POST' }
    ),
  restoreBackup: (filename: string) =>
    request<{ restored: { restoredFrom: string; safetyBackupPath: string; integrityCheck: string; customerCount: number } }>(
      '/api/backup/restore',
      { method: 'POST', body: JSON.stringify({ filename }) }
    ),
  shutdownApp: () => request<{ ok: boolean; message: string }>('/api/app/shutdown', { method: 'POST' })
};
