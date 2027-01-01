import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Package, Pencil, Plus, Search, Trash2, Truck, Users, X } from 'lucide-react';
import {
  api,
  formatINR,
  parseRupeesInput,
  type CategoryRecord,
  type CustomerRecord,
  type ItemRecord,
  type SupplierRecord,
  type UnitRecord
} from '../api';
import { ConfirmDialog, Modal } from './ui/Modal';
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Select } from './ui/Primitives';

export function CustomersView(props: {
  customers: CustomerRecord[];
  onReload: (q?: string) => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const didMountRef = useRef(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('');

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      void props.onReload(search);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  function openCreate() {
    setEditId(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setStateCode('');
    setModalError('');
    setModalOpen(true);
  }

  function openEdit(c: CustomerRecord) {
    setEditId(c.id);
    setName(c.customer_name);
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setAddress(c.address || '');
    setGstin(c.gstin || '');
    setStateCode(c.state_code || '');
    setModalError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    props.onError('');
    setModalError('');
    setSaving(true);
    try {
      const payload = {
        customer_name: name,
        phone,
        email,
        address,
        gstin: gstin || null,
        state_code: stateCode || null
      };
      if (editId) {
        await api.updateCustomer(editId, payload);
        props.onNotice('Customer updated.');
      } else {
        await api.createCustomer(payload);
        props.onNotice('Customer added.');
      }
      setModalOpen(false);
      await props.onReload(search);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save customer';
      setModalError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError('');
    setSaving(true);
    try {
      await api.deleteCustomer(deleteTarget.id);
      props.onNotice(`Deleted customer "${deleteTarget.customer_name}".`);
      setDeleteTarget(null);
      await props.onReload(search);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        subtitle={`${props.customers.length} customer record(s) stored locally`}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus size={15} />
            <span>Add Customer</span>
          </Button>
        }
      />

      <Card padding="p-0" className="overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border-color)' }}>
          <div className="relative w-full sm:w-80">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Search customers by name, phone, or email"
              placeholder="Search by name, phone, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="themed-input w-full rounded-lg pl-9 pr-8 py-2 text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear customer search"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {props.customers.length === 0 ? (
          <EmptyState
            icon={<Users size={18} />}
            title="No customers found"
            description={
              search.trim()
                ? 'No customers match your search filter.'
                : 'Add your first customer to link quotations, invoices, and payments.'
            }
            action={
              search.trim() ? (
                <Button size="sm" variant="secondary" onClick={() => setSearch('')}>
                  Clear Search
                </Button>
              ) : (
                <Button size="sm" onClick={openCreate}>
                  <Plus size={14} />
                  <span>Add Customer</span>
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                  <th className="py-3 px-4 font-semibold">Customer Name</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">Address</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {props.customers.map((c) => (
                  <tr key={c.id} className="themed-row border-b transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-3 px-4">
                      <p className="font-medium">{c.customer_name}</p>
                      {(c.gstin || c.state_code) && (
                        <p className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {c.gstin ? `GSTIN: ${c.gstin}` : ''}
                          {c.gstin && c.state_code ? ' · ' : ''}
                          {c.state_code ? `State: ${c.state_code}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{c.phone || '—'}</td>
                    <td className="py-3 px-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{c.email || '—'}</td>
                    <td className="py-3 px-4 text-xs max-w-xs truncate" style={{ color: 'var(--text-secondary)' }}>{c.address || '—'}</td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        aria-label={`Edit customer ${c.customer_name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary-text)' }}
                      >
                        <Pencil size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(c);
                        }}
                        aria-label={`Delete customer ${c.customer_name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 size={12} />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        title={editId ? 'Edit Customer' : 'Add Customer'}
        subtitle="Customer snapshot details are preserved automatically on quotations and invoices."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {modalError && <Alert tone="danger">{modalError}</Alert>}
          <Input required label="Customer Name *" placeholder="Full name or company" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Phone" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email" type="email" placeholder="customer@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Input label="Address" placeholder="Street, city, pincode" value={address} onChange={(e) => setAddress(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="GSTIN (optional)" placeholder="15-character GSTIN" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <Input label="State Code (optional)" maxLength={2} placeholder="e.g. 33" value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving...' : editId ? 'Update Customer' : 'Save Customer'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        description={`Are you sure you want to delete "${deleteTarget?.customer_name}"? Existing invoices and quotations keep their historical customer snapshot.`}
        confirmLabel="Delete Customer"
        danger
        busy={saving}
        error={deleteError}
        onCancel={() => {
          setDeleteError('');
          setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export function SuppliersView(props: {
  suppliers: SupplierRecord[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { suppliers, onChanged, onError, onNotice } = props;
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SupplierRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.supplier_name.toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setStateCode('');
    setNotes('');
    setModalError('');
    setModalOpen(true);
  }

  function openEdit(s: SupplierRecord) {
    setEditingId(s.id);
    setName(s.supplier_name);
    setPhone(s.phone || '');
    setEmail(s.email || '');
    setAddress(s.address || '');
    setGstin(s.gstin || '');
    setStateCode(s.state_code || '');
    setNotes(s.notes || '');
    setModalError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    onError('');
    setModalError('');
    setSaving(true);
    try {
      const payload = {
        supplier_name: name,
        phone,
        email,
        address,
        gstin,
        state_code: stateCode,
        notes: notes.trim() || null
      };
      if (editingId) {
        await api.updateSupplier(editingId, payload);
        onNotice('Supplier updated.');
      } else {
        await api.createSupplier(payload);
        onNotice('Supplier added.');
      }
      setModalOpen(false);
      await onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save supplier';
      setModalError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError('');
    setSaving(true);
    try {
      await api.deleteSupplier(deleteTarget.id);
      onNotice(`Deleted supplier "${deleteTarget.supplier_name}".`);
      setDeleteTarget(null);
      await onChanged();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Suppliers"
        subtitle={`${suppliers.length} supplier(s) configured`}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus size={15} />
            <span>Add Supplier</span>
          </Button>
        }
      />

      <Card padding="p-0" className="overflow-hidden">
        <div className="p-4 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--border-color)' }}>
          <div className="relative w-full sm:w-80">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Filter suppliers"
              placeholder="Filter suppliers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="themed-input w-full rounded-lg pl-9 pr-8 py-2 text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear supplier search"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Truck size={18} />}
            title="No suppliers found"
            description="Add material, epoxy, and coating suppliers to keep your directory organized."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus size={14} />
                <span>Add Supplier</span>
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                  <th className="py-3 px-4 font-semibold">Supplier Name</th>
                  <th className="py-3 px-4 font-semibold">Phone</th>
                  <th className="py-3 px-4 font-semibold">Email</th>
                  <th className="py-3 px-4 font-semibold">GSTIN</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="themed-row border-b transition-colors" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-3 px-4">
                      <p className="font-medium">{s.supplier_name}</p>
                      {s.notes && (
                        <p className="text-[11px] truncate max-w-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {s.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{s.phone || '—'}</td>
                    <td className="py-3 px-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{s.email || '—'}</td>
                    <td className="py-3 px-4 font-mono text-xs">{s.gstin || '—'}</td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        aria-label={`Edit supplier ${s.supplier_name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary-text)' }}
                      >
                        <Pencil size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(s);
                        }}
                        aria-label={`Delete supplier ${s.supplier_name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 size={12} />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} title={editingId ? 'Edit Supplier' : 'Add Supplier'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {modalError && <Alert tone="danger">{modalError}</Alert>}
          <Input required label="Supplier Name *" placeholder="Supplier business name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <Input label="State Code (optional)" maxLength={2} value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
          </div>
          <div>
            <label htmlFor="supplier-notes" className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              Notes (optional)
            </label>
            <textarea
              id="supplier-notes"
              rows={2}
              placeholder="Payment terms, delivery lead times, or material specialties"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="themed-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update Supplier' : 'Save Supplier'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Supplier"
        description={`Delete supplier "${deleteTarget?.supplier_name}"?`}
        confirmLabel="Delete Supplier"
        danger
        busy={saving}
        error={deleteError}
        onCancel={() => {
          setDeleteError('');
          setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export function ItemsView(props: {
  items: ItemRecord[];
  categories: CategoryRecord[];
  units: UnitRecord[];
  gstEnabled: boolean;
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { items, categories, units, gstEnabled, onChanged, onError, onNotice } = props;
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ItemRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'product' | 'service'>('all');

  const [itemType, setItemType] = useState<'product' | 'service'>('product');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [gstPct, setGstPct] = useState('0');
  const [isActive, setIsActive] = useState(true);

  const filtered = items.filter((it) => {
    if (typeFilter !== 'all' && it.item_type !== typeFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      (it.sku || '').toLowerCase().includes(q) ||
      (it.description || '').toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditingId(null);
    setItemType('product');
    setName('');
    setDescription('');
    setSku('');
    setCategoryId('');
    setUnitId('');
    setHsnSac('');
    setPriceRupees('');
    setGstPct('0');
    setIsActive(true);
    setModalError('');
    setModalOpen(true);
  }

  function openEdit(it: ItemRecord) {
    setEditingId(it.id);
    setItemType(it.item_type);
    setName(it.name);
    setDescription(it.description || '');
    setSku(it.sku || '');
    setCategoryId(it.category_id || '');
    setUnitId(it.unit_id || '');
    setHsnSac(it.hsn_sac || '');
    setPriceRupees((it.unit_price_paise / 100).toFixed(2));
    setGstPct(String(it.gst_rate_bps / 100));
    setIsActive(it.is_active !== 0);
    setModalError('');
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    onError('');
    setModalError('');
    setSaving(true);
    try {
      const unitPricePaise = parseRupeesInput(priceRupees);
      const gstBps = Math.round(Number(gstPct || '0') * 100);
      const payload = {
        item_type: itemType,
        name,
        description: description.trim() || null,
        sku,
        category_id: categoryId || null,
        unit_id: unitId || null,
        hsn_sac: hsnSac || null,
        unit_price_paise: unitPricePaise,
        gst_rate_bps: gstBps,
        is_active: isActive ? 1 : 0
      };
      if (editingId) {
        await api.updateItem(editingId, payload);
        onNotice('Item updated.');
      } else {
        await api.createItem(payload);
        onNotice('Item added.');
      }
      setModalOpen(false);
      await onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save item';
      setModalError(msg);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteError('');
    setSaving(true);
    try {
      await api.deleteItem(deleteTarget.id);
      onNotice(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await onChanged();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products & Services"
        subtitle={`${items.length} catalog item(s) available for quotations & billing`}
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus size={15} />
            <span>Add Product / Service</span>
          </Button>
        }
      />

      <Card padding="p-0" className="overflow-hidden">
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border-color)' }}>
          <div className="relative w-full sm:w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Filter items by name, SKU, or description"
              placeholder="Filter items by name or SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="themed-input w-full rounded-lg pl-9 pr-8 py-2 text-sm"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear item search"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="flex gap-1.5">
            {(['all', 'product', 'service'] as const).map((t) => (
              <Button key={t} type="button" size="sm" variant={typeFilter === t ? 'primary' : 'secondary'} onClick={() => setTypeFilter(t)}>
                <span className="capitalize">{t === 'all' ? 'All' : `${t}s`}</span>
              </Button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Package size={18} />}
            title="No products or services found"
            description="Add epoxy coatings, resin kits, or flooring services to speed up quotation and invoice creation."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus size={14} />
                <span>Add Product / Service</span>
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="themed-thead border-b text-left text-xs uppercase tracking-wider" style={{ borderColor: 'var(--border-color)' }}>
                  <th className="py-3 px-4 font-semibold">Item Name</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Unit</th>
                  <th className="py-3 px-4 font-semibold text-right">Unit Rate</th>
                  {gstEnabled && <th className="py-3 px-4 font-semibold text-right">GST %</th>}
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((it) => (
                  <tr
                    key={it.id}
                    className={`themed-row border-b transition-colors ${it.is_active === 0 ? 'opacity-70' : ''}`}
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium">{it.name}</p>
                        {it.is_active === 0 && <Badge tone="neutral">Inactive</Badge>}
                      </div>
                      {it.description && (
                        <p className="text-[11px] truncate max-w-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {it.description}
                        </p>
                      )}
                      {it.sku && <p className="text-[11px] font-mono" style={{ color: 'var(--text-secondary)' }}>SKU: {it.sku}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <Badge tone={it.item_type === 'product' ? 'secondary' : 'brand'}>{it.item_type}</Badge>
                    </td>
                    <td className="py-3 px-4 text-xs" style={{ color: 'var(--text-secondary)' }}>{it.category_name || '—'}</td>
                    <td className="py-3 px-4 text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>{it.unit_code || '—'}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(it.unit_price_paise)}</td>
                    {gstEnabled && <td className="py-3 px-4 text-right tabular-nums">{(it.gst_rate_bps / 100).toFixed(0)}%</td>}
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(it)}
                        aria-label={`Edit item ${it.name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary-text)' }}
                      >
                        <Pencil size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(it);
                        }}
                        aria-label={`Delete item ${it.name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        <Trash2 size={12} />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} title={editingId ? 'Edit Product / Service' : 'Add Product / Service'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {modalError && <Alert tone="danger">{modalError}</Alert>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Type" value={itemType} onChange={(e) => setItemType(e.target.value as 'product' | 'service')}>
              <option value="product">Product</option>
              <option value="service">Service</option>
            </Select>
            <Input label="SKU (optional)" value={sku} onChange={(e) => setSku(e.target.value)} />
          </div>
          <Input required label="Item Name *" placeholder="e.g. Metallic Epoxy Top Coat" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Description (optional)" placeholder="Specs, coverage, or finish notes" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">No Category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select label="Unit" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">Select Unit</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input required label="Unit Rate (₹) *" placeholder="0.00" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} />
            {gstEnabled && (
              <>
                <Input label="HSN / SAC" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} />
                <Select label="GST Rate" value={gstPct} onChange={(e) => setGstPct(e.target.value)}>
                  <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option>
                </Select>
              </>
            )}
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <span>Active in catalog</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Update Item' : 'Save Item'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Catalog Item"
        description={`Delete "${deleteTarget?.name}" from catalog? Historical quotations and invoices keep their item snapshots.`}
        confirmLabel="Delete Item"
        danger
        busy={saving}
        error={deleteError}
        onCancel={() => {
          setDeleteError('');
          setDeleteTarget(null);
        }}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
