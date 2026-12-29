import { useState, type FormEvent } from 'react';
import { Package, Pencil, Search, Trash2, Truck, Users } from 'lucide-react';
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
import { Badge, Button, Card, EmptyState, Input, Select } from './ui/Primitives';

export function CustomersView(props: {
  customers: CustomerRecord[];
  onReload: (q?: string) => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('');

  function reset() {
    setEditId(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setStateCode('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    props.onError('');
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
      reset();
      await props.onReload(search);
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to save customer');
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-base font-semibold">{editId ? 'Edit Customer' : 'Add Customer'}</h3>
          {editId && (
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              Cancel Edit
            </Button>
          )}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input required placeholder="Customer Name *" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="md:col-span-2">
            <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Input placeholder="GSTIN (opt)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <div className="w-24">
              <Input placeholder="State" maxLength={2} value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            </div>
          </div>
          <div className="md:col-span-3">
            <Button type="submit">{editId ? 'Update Customer' : 'Add Customer'}</Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h3 className="text-base font-semibold">Customers ({props.customers.length})</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await props.onReload(search);
            }}
            className="flex gap-2"
          >
            <div className="w-56">
              <Input placeholder="Search name, phone, email..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              <Search size={14} />
              <span>Search</span>
            </Button>
          </form>
        </div>

        {props.customers.length === 0 ? (
          <EmptyState
            icon={<Users size={18} />}
            title="No customers found"
            description="Add a customer above or adjust your search query."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Address</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {props.customers.map((c) => (
                  <tr key={c.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 font-medium">{c.customer_name}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{c.phone || '—'}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{c.email || '—'}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{c.address || '—'}</td>
                    <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(c.id);
                          setName(c.customer_name);
                          setPhone(c.phone || '');
                          setEmail(c.email || '');
                          setAddress(c.address || '');
                          setGstin(c.gstin || '');
                          setStateCode(c.state_code || '');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        <Pencil size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete customer "${c.customer_name}"?`)) return;
                          try {
                            await api.deleteCustomer(c.id);
                            props.onNotice('Customer deleted.');
                            await props.onReload(search);
                          } catch (err) {
                            props.onError(err instanceof Error ? err.message : 'Delete failed');
                          }
                        }}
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('');

  function reset() {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setGstin('');
    setStateCode('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    onError('');
    try {
      const payload = { supplier_name: name, phone, email, address, gstin, state_code: stateCode };
      if (editingId) {
        await api.updateSupplier(editingId, payload);
        onNotice('Supplier updated.');
      } else {
        await api.createSupplier(payload);
        onNotice('Supplier added.');
      }
      reset();
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save supplier');
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-base font-semibold">{editingId ? 'Edit Supplier' : 'Add Supplier'}</h3>
          {editingId && (
            <Button type="button" variant="ghost" size="sm" onClick={reset}>
              Cancel
            </Button>
          )}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input required placeholder="Supplier Name *" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="md:col-span-2">
            <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Input placeholder="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <div className="w-24">
              <Input placeholder="State" maxLength={2} value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            </div>
          </div>
          <div className="md:col-span-3">
            <Button type="submit">{editingId ? 'Update Supplier' : 'Add Supplier'}</Button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="text-base font-semibold mb-3">Suppliers ({suppliers.length})</h3>
        {suppliers.length === 0 ? (
          <EmptyState icon={<Truck size={18} />} title="No suppliers yet" description="Add your material and chemical suppliers above." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">GSTIN</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 font-medium">{s.supplier_name}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{s.phone || '—'}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{s.email || '—'}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{s.gstin || '—'}</td>
                    <td className="py-2.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(s.id);
                          setName(s.supplier_name);
                          setPhone(s.phone || '');
                          setEmail(s.email || '');
                          setAddress(s.address || '');
                          setGstin(s.gstin || '');
                          setStateCode(s.state_code || '');
                        }}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete supplier "${s.supplier_name}"?`)) return;
                          try {
                            await api.deleteSupplier(s.id);
                            onNotice('Supplier deleted.');
                            await onChanged();
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Delete failed');
                          }
                        }}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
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
      </Card>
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemType, setItemType] = useState<'product' | 'service'>('product');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [gstPct, setGstPct] = useState('0');

  function reset() {
    setEditingId(null);
    setItemType('product');
    setName('');
    setSku('');
    setCategoryId('');
    setUnitId('');
    setHsnSac('');
    setPriceRupees('');
    setGstPct('0');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    onError('');
    try {
      const unitPricePaise = parseRupeesInput(priceRupees);
      const gstBps = Math.round(Number(gstPct || '0') * 100);
      const payload = {
        item_type: itemType,
        name,
        sku,
        category_id: categoryId || null,
        unit_id: unitId || null,
        hsn_sac: hsnSac || null,
        unit_price_paise: unitPricePaise,
        gst_rate_bps: gstBps
      };
      if (editingId) {
        await api.updateItem(editingId, payload);
        onNotice('Item updated.');
      } else {
        await api.createItem(payload);
        onNotice('Item added.');
      }
      reset();
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save item');
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-base font-semibold">{editingId ? 'Edit Product / Service' : 'Add Product / Service'}</h3>
          {editingId && <Button type="button" variant="ghost" size="sm" onClick={reset}>Cancel</Button>}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Select value={itemType} onChange={(e) => setItemType(e.target.value as 'product' | 'service')}>
            <option value="product">Product</option>
            <option value="service">Service</option>
          </Select>
          <div className="md:col-span-2">
            <Input required placeholder="Item Name *" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Input placeholder="SKU (optional)" value={sku} onChange={(e) => setSku(e.target.value)} />
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">No Category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">Select Unit</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
          </Select>
          <Input required placeholder="Unit Price (₹) *" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} />
          {gstEnabled ? (
            <div className="flex gap-2">
              <Input placeholder="HSN/SAC" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} />
              <div className="w-24">
                <Select value={gstPct} onChange={(e) => setGstPct(e.target.value)}>
                  <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option>
                </Select>
              </div>
            </div>
          ) : (
            <div className="flex items-center text-xs" style={{ color: 'var(--text-secondary)' }}>GST disabled in Settings</div>
          )}
          <div className="md:col-span-4">
            <Button type="submit">{editingId ? 'Update Item' : 'Add Item'}</Button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="text-base font-semibold mb-3">Products &amp; Services ({items.length})</h3>
        {items.length === 0 ? (
          <EmptyState icon={<Package size={18} />} title="No items yet" description="Add products or services for quotations and invoices." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Unit</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  {gstEnabled && <th className="py-2 pr-3 text-right">GST</th>}
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 font-medium">{it.name}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={it.item_type === 'product' ? 'brand' : 'neutral'}>{it.item_type}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{it.category_name || '—'}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{it.unit_code || '—'}</td>
                    <td className="py-2.5 pr-3 text-right font-medium">{formatINR(it.unit_price_paise)}</td>
                    {gstEnabled && <td className="py-2.5 pr-3 text-right">{(it.gst_rate_bps / 100).toFixed(0)}%</td>}
                    <td className="py-2.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(it.id);
                          setItemType(it.item_type);
                          setName(it.name);
                          setSku(it.sku || '');
                          setCategoryId(it.category_id || '');
                          setUnitId(it.unit_id || '');
                          setHsnSac(it.hsn_sac || '');
                          setPriceRupees((it.unit_price_paise / 100).toFixed(2));
                          setGstPct(String(it.gst_rate_bps / 100));
                        }}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete "${it.name}"?`)) return;
                          try {
                            await api.deleteItem(it.id);
                            onNotice('Item deleted.');
                            await onChanged();
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Delete failed');
                          }
                        }}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--status-danger)' }}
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
      </Card>
    </div>
  );
}
