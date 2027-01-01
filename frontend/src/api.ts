export interface UserInfo {
  id: string;
  username: string;
  role: string;
  businessName: string;
  gstEnabled: boolean;
  gstin: string | null;
}

export interface BusinessProfile {
  id: string;
  business_name: string;
  business_type: string;
  gstin: string | null;
  gst_enabled: boolean;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  state_code: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  invoice_prefix: string;
  quotation_prefix: string;
  terms_and_conditions: string | null;
}

export interface CustomerRecord {
  id: string;
  customer_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin?: string | null;
  state_code?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupplierRecord {
  id: string;
  supplier_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  state_code: string | null;
  notes: string | null;
}

export interface CategoryRecord {
  id: string;
  name: string;
  description: string | null;
}

export interface UnitRecord {
  id: string;
  code: string;
  name: string;
}

export interface ItemRecord {
  id: string;
  item_type: 'product' | 'service';
  sku: string | null;
  name: string;
  description: string | null;
  category_id: string | null;
  category_name?: string | null;
  unit_id: string | null;
  unit_code?: string | null;
  hsn_sac: string | null;
  unit_price_paise: number;
  gst_rate_bps: number;
  is_active: number;
}

export interface DocLineItem {
  id?: string;
  item_id?: string | null;
  item_name_snapshot: string;
  hsn_sac_snapshot: string | null;
  unit_code_snapshot: string | null;
  quantity_milli: number;
  unit_price_paise: number;
  discount_paise: number;
  gst_rate_bps: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  line_total_paise: number;
}

export interface MeasurementInputDto {
  section_name: string;
  unit_mode: 'decimal_ft' | 'ft_in';
  length_ft: string;
  length_in?: string;
  width_ft: string;
  width_in?: string;
  quantity?: string;
}

export interface CalculatedMeasurementRecord {
  id?: string;
  section_name: string;
  unit_mode: 'decimal_ft' | 'ft_in';
  length_milli_in: number;
  width_milli_in: number;
  length_display: string;
  width_display: string;
  quantity_milli?: number;
  area_milli_sqft: number;
  sort_order: number;
}

export interface SqftPricingEstimate {
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  gst_applied: boolean;
  is_interstate: boolean;
}

export interface MaterialEstimateInputDto {
  material_name: string;
  unit_code: string;
  coverage_sqft_per_unit: string;
  notes?: string;
}

export interface CalculatedMaterialRecord {
  id?: string;
  material_name: string;
  unit_code: string;
  coverage_milli_sqft_per_unit: number;
  estimated_qty_milli: number;
  notes: string | null;
}

export interface QuotationRecord {
  id: string;
  quotation_number: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  customer_phone_snapshot: string | null;
  customer_email_snapshot: string | null;
  customer_address_snapshot: string | null;
  customer_gstin_snapshot: string | null;
  customer_state_code_snapshot?: string | null;
  issue_date: string;
  valid_until: string | null;
  status: string;
  gst_enabled_snapshot: number;
  is_interstate: number;
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  total_area_milli_sqft?: number;
  notes: string | null;
  terms: string | null;
  converted_invoice_id: string | null;
}

export interface InvoiceRecord {
  id: string;
  invoice_number: string;
  quotation_id: string | null;
  customer_id: string | null;
  business_name_snapshot: string;
  business_gstin_snapshot: string | null;
  business_address_snapshot: string | null;
  customer_name_snapshot: string;
  customer_phone_snapshot: string | null;
  customer_email_snapshot: string | null;
  customer_address_snapshot: string | null;
  customer_gstin_snapshot: string | null;
  customer_state_code_snapshot?: string | null;
  invoice_date: string;
  due_date: string | null;
  status: string;
  gst_enabled_snapshot: number;
  is_interstate: number;
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  amount_paid_paise: number;
  balance_due_paise: number;
  notes: string | null;
  terms: string | null;
}

export interface PaymentRecord {
  id: string;
  invoice_id: string;
  invoice_number?: string;
  customer_name_snapshot?: string;
  payment_date: string;
  amount_paise: number;
  payment_mode: string;
  reference_number: string | null;
  notes: string | null;
}

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BrandingProfile {
  business_id: string;
  business_name?: string;
  has_logo: boolean;
  logo_mime: string | null;
  logo_width: number | null;
  logo_height: number | null;
  logo_size_bytes: number | null;
  theme_mode: 'light' | 'dark';
  theme_source: 'logo' | 'preset' | 'manual';
  preset_id: string;
  generated_palette: Record<string, string> | null;
  manual_palette: Record<string, string> | null;
  sidebar_collapsed: boolean;
  updated_at: string;
}

export interface DashboardResponse {
  counts: {
    customers: number;
    suppliers: number;
    items: number;
    quotations: number;
    invoices: number;
    pending_quotations?: number;
  };
  sales: {
    total_sales_paise: number;
    total_collected_paise: number;
    total_pending_paise: number;
    total_gst_paise: number;
  };
  recent_invoices?: InvoiceRecord[];
  recent_quotations?: QuotationRecord[];
  recent_payments?: PaymentRecord[];
  monthly_revenue?: Array<{ month: string; invoiced_paise: number; collected_paise: number }>;
}

/** Display helper only. Authoritative financial math runs in backend integer paise. */
export function formatINR(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.trunc(paise || 0));
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}₹${rupees.toLocaleString('en-IN')}.${rem}`;
}

export function parseRupeesInput(value: string): number {
  const cleaned = value.trim();
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a valid amount with at most 2 decimal places');
  }
  const [r, p = ''] = cleaned.split('.');
  return Number(r) * 100 + Number(p.padEnd(2, '0'));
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
    request<{ user: UserInfo }>('/api/setup/admin', { method: 'POST', body: JSON.stringify(payload) }),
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
  shutdownApp: () => request<{ ok: boolean }>('/api/app/shutdown', { method: 'POST' }),

  // Business
  getBusiness: () => request<{ business: BusinessProfile }>('/api/business'),
  updateBusiness: (payload: Partial<BusinessProfile>) =>
    request<{ business: BusinessProfile }>('/api/business', { method: 'PUT', body: JSON.stringify(payload) }),

  // Customers
  listCustomers: (query = '') =>
    request<{ customers: CustomerRecord[] }>(`/api/customers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`),
  createCustomer: (payload: Partial<CustomerRecord>) =>
    request<{ customer: CustomerRecord }>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id: string, payload: Partial<CustomerRecord>) =>
    request<{ customer: CustomerRecord }>(`/api/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCustomer: (id: string) =>
    request<{ ok: boolean }>(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Suppliers
  listSuppliers: (query = '') =>
    request<{ suppliers: SupplierRecord[] }>(`/api/suppliers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`),
  createSupplier: (payload: Partial<SupplierRecord>) =>
    request<{ supplier: SupplierRecord }>('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: string, payload: Partial<SupplierRecord>) =>
    request<{ supplier: SupplierRecord }>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSupplier: (id: string) =>
    request<{ ok: boolean }>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Categories & Units
  listCategories: () => request<{ categories: CategoryRecord[] }>('/api/categories'),
  createCategory: (payload: { name: string; description?: string }) =>
    request<{ category: CategoryRecord }>('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: string, payload: { name: string; description?: string | null }) =>
    request<{ category: CategoryRecord }>(`/api/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteCategory: (id: string) =>
    request<{ ok: boolean }>(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listUnits: () => request<{ units: UnitRecord[] }>('/api/units'),
  createUnit: (payload: { code: string; name: string }) =>
    request<{ unit: UnitRecord }>('/api/units', { method: 'POST', body: JSON.stringify(payload) }),
  updateUnit: (id: string, payload: { code: string; name: string }) =>
    request<{ unit: UnitRecord }>(`/api/units/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  deleteUnit: (id: string) =>
    request<{ ok: boolean }>(`/api/units/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Items
  listItems: (query = '') =>
    request<{ items: ItemRecord[] }>(`/api/items${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`),
  createItem: (payload: Record<string, unknown>) =>
    request<{ item: ItemRecord }>('/api/items', { method: 'POST', body: JSON.stringify(payload) }),
  updateItem: (id: string, payload: Record<string, unknown>) =>
    request<{ item: ItemRecord }>(`/api/items/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteItem: (id: string) =>
    request<{ ok: boolean }>(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Quotations
  listQuotations: () => request<{ quotations: QuotationRecord[] }>('/api/quotations'),
  getQuotation: (id: string) =>
    request<{
      quotation: QuotationRecord;
      items: DocLineItem[];
      measurements: CalculatedMeasurementRecord[];
      material_estimates: CalculatedMaterialRecord[];
    }>(`/api/quotations/${encodeURIComponent(id)}`),
  calculateSqft: (payload: {
    measurements: MeasurementInputDto[];
    material_estimates?: MaterialEstimateInputDto[];
    pricing?: {
      rate_per_sqft_paise?: number;
      discount_paise?: number;
      apply_gst?: boolean;
      gst_rate_bps?: number;
      is_interstate?: boolean;
    };
  }) =>
    request<{
      measurements: CalculatedMeasurementRecord[];
      total_area_milli_sqft: number;
      material_estimates: CalculatedMaterialRecord[];
      pricing: SqftPricingEstimate | null;
    }>('/api/quotations/calculate-sqft', { method: 'POST', body: JSON.stringify(payload) }),
  createQuotation: (payload: Record<string, unknown>) =>
    request<{
      quotation: QuotationRecord;
      items: DocLineItem[];
      measurements: CalculatedMeasurementRecord[];
      material_estimates: CalculatedMaterialRecord[];
    }>('/api/quotations', { method: 'POST', body: JSON.stringify(payload) }),
  updateQuotation: (id: string, payload: Record<string, unknown>) =>
    request<{
      quotation: QuotationRecord;
      items: DocLineItem[];
      measurements: CalculatedMeasurementRecord[];
      material_estimates: CalculatedMaterialRecord[];
    }>(`/api/quotations/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateQuotationStatus: (id: string, status: string) =>
    request<{ quotation: QuotationRecord }>(`/api/quotations/${encodeURIComponent(id)}/status`, { method: 'POST', body: JSON.stringify({ status }) }),
  convertQuotation: (id: string) =>
    request<{ invoice: InvoiceRecord; items: DocLineItem[] }>(`/api/quotations/${encodeURIComponent(id)}/convert`, { method: 'POST' }),
  deleteQuotation: (id: string) =>
    request<{ ok: boolean }>(`/api/quotations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Invoices
  listInvoices: (status = '') =>
    request<{ invoices: InvoiceRecord[] }>(`/api/invoices${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  getInvoice: (id: string) =>
    request<{ invoice: InvoiceRecord; items: DocLineItem[]; payments: PaymentRecord[] }>(`/api/invoices/${encodeURIComponent(id)}`),
  createInvoice: (payload: Record<string, unknown>) =>
    request<{ invoice: InvoiceRecord; items: DocLineItem[] }>('/api/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  updateInvoice: (id: string, payload: Record<string, unknown>) =>
    request<{ invoice: InvoiceRecord; items: DocLineItem[]; payments: PaymentRecord[] }>(
      `/api/invoices/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
  cancelInvoice: (id: string) =>
    request<{ invoice: InvoiceRecord }>(`/api/invoices/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),

  // Payments
  listPayments: () => request<{ payments: PaymentRecord[] }>('/api/payments'),
  createPayment: (payload: Record<string, unknown>) =>
    request<{ payment: PaymentRecord; invoice: InvoiceRecord }>('/api/payments', { method: 'POST', body: JSON.stringify(payload) }),
  deletePayment: (id: string) =>
    request<{ ok: boolean }>(`/api/payments/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Reports
  getDashboard: () => request<DashboardResponse>('/api/reports/dashboard'),
  getSalesReport: (from: string, to: string) =>
    request<{
      from: string;
      to: string;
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
      payments: PaymentRecord[];
      payment_summary: {
        payment_count: number;
        total_collected_paise: number;
      };
      outstanding_invoices: InvoiceRecord[];
    }>(`/api/reports/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

  // Backup
  listBackups: () => request<{ backupsDir: string; backups: BackupEntry[] }>('/api/backup/list'),
  createBackup: () =>
    request<{ backup: { filename: string; filePath: string; sizeBytes: number; integrityCheck: string } }>('/api/backup', { method: 'POST' }),
  restoreBackup: (filename: string) =>
    request<{
      requiresRelogin?: boolean;
      restored: {
        restoredFrom: string;
        safetyBackupPath: string;
        integrityCheck: string;
        customerCount: number;
        requiresRelogin?: boolean;
      };
    }>('/api/backup/restore', { method: 'POST', body: JSON.stringify({ filename }) }),

  // Branding & Theme
  getPublicBranding: () => request<{ branding: BrandingProfile | null }>('/api/branding/public'),
  getBranding: () => request<{ branding: BrandingProfile }>('/api/branding'),
  updateBranding: (payload: {
    theme_mode?: 'light' | 'dark';
    theme_source?: 'logo' | 'preset' | 'manual';
    preset_id?: string;
    generated_palette?: Record<string, string> | null;
    manual_palette?: Record<string, string> | null;
    sidebar_collapsed?: boolean;
  }) => request<{ branding: BrandingProfile }>('/api/branding', { method: 'PUT', body: JSON.stringify(payload) }),
  uploadLogo: async (file: File) => {
    let contentType = file.type;
    if (!contentType) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.png')) contentType = 'image/png';
      else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) contentType = 'image/jpeg';
      else if (lower.endsWith('.webp')) contentType = 'image/webp';
      else contentType = 'application/octet-stream';
    }
    const headers: Record<string, string> = {
      'Content-Type': contentType
    };
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
    const res = await fetch('/api/branding/logo', {
      method: 'POST',
      headers,
      body: file,
      credentials: 'same-origin'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Logo upload failed (${res.status})`);
    }
    return data as { branding: BrandingProfile };
  },
  deleteLogo: () => request<{ branding: BrandingProfile }>('/api/branding/logo', { method: 'DELETE' })
};
