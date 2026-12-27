import { useState, type FormEvent } from 'react';
import {
  api,
  formatINR,
  parseRupeesInput,
  type CategoryRecord,
  type ItemRecord,
  type SupplierRecord,
  type UnitRecord
} from '../api';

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
      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="text-base font-semibold">{editingId ? 'Edit Supplier' : 'Add Supplier'}</h2>
          {editingId && <button type="button" onClick={reset} className="text-xs text-slate-600 hover:underline">Cancel</button>}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input required placeholder="Supplier Name *" value={name} onChange={(e) => setName(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
          <div className="flex gap-2">
            <input placeholder="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="State Code" maxLength={2} value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="w-24 rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="md:col-span-3">
            <button type="submit" className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
              {editingId ? 'Update Supplier' : 'Add Supplier'}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold mb-3">Suppliers ({suppliers.length})</h2>
        {suppliers.length === 0 ? (
          <p className="text-sm text-slate-500">No suppliers added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">GSTIN</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium">{s.supplier_name}</td>
                    <td className="py-2 pr-3 text-slate-600">{s.phone || '—'}</td>
                    <td className="py-2 pr-3 text-slate-600">{s.email || '—'}</td>
                    <td className="py-2 pr-3 font-mono text-xs">{s.gstin || '—'}</td>
                    <td className="py-2 text-right space-x-2">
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
                        className="text-xs text-blue-600 hover:underline"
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
      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="text-base font-semibold">{editingId ? 'Edit Product / Service' : 'Add Product / Service'}</h2>
          {editingId && <button type="button" onClick={reset} className="text-xs text-slate-600 hover:underline">Cancel</button>}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select value={itemType} onChange={(e) => setItemType(e.target.value as 'product' | 'service')} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="product">Product</option>
            <option value="service">Service</option>
          </select>
          <input required placeholder="Item Name *" value={name} onChange={(e) => setName(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm md:col-span-2" />
          <input placeholder="SKU (optional)" value={sku} onChange={(e) => setSku(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">No Category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select Unit</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
          </select>
          <input required placeholder="Unit Price (₹) *" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          {gstEnabled ? (
            <div className="flex gap-2">
              <input placeholder="HSN/SAC" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} className="w-1/2 rounded-md border border-slate-300 px-3 py-2 text-sm" />
              <select value={gstPct} onChange={(e) => setGstPct(e.target.value)} className="w-1/2 rounded-md border border-slate-300 px-2 py-2 text-sm">
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
            </div>
          ) : (
            <div className="flex items-center text-xs text-slate-500">GST disabled in Settings</div>
          )}
          <div className="md:col-span-4">
            <button type="submit" className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
              {editingId ? 'Update Item' : 'Add Item'}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold mb-3">Products &amp; Services ({items.length})</h2>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No items added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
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
                  <tr key={it.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-medium">{it.name}</td>
                    <td className="py-2 pr-3 capitalize text-slate-600">{it.item_type}</td>
                    <td className="py-2 pr-3 text-slate-600">{it.category_name || '—'}</td>
                    <td className="py-2 pr-3 text-slate-600">{it.unit_code || '—'}</td>
                    <td className="py-2 pr-3 text-right">{formatINR(it.unit_price_paise)}</td>
                    {gstEnabled && <td className="py-2 pr-3 text-right">{(it.gst_rate_bps / 100).toFixed(0)}%</td>}
                    <td className="py-2 text-right space-x-2">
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
                        className="text-xs text-blue-600 hover:underline"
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
    </div>
  );
}
