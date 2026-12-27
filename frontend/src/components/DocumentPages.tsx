import { useState, type FormEvent } from 'react';
import {
  api,
  formatINR,
  parseRupeesInput,
  type CustomerRecord,
  type InvoiceRecord,
  type ItemRecord,
  type PaymentRecord,
  type QuotationRecord
} from '../api';

interface DraftLine {
  item_id: string;
  item_name: string;
  unit_code: string;
  hsn_sac: string;
  qty: string;
  priceRupees: string;
  gstPct: string;
}

const emptyLine = (): DraftLine => ({
  item_id: '',
  item_name: '',
  unit_code: 'PCS',
  hsn_sac: '',
  qty: '1',
  priceRupees: '0',
  gstPct: '0'
});

function DocumentComposer(props: {
  kind: 'quotation' | 'invoice';
  customers: CustomerRecord[];
  items: ItemRecord[];
  gstEnabled: boolean;
  onCreated: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { kind, customers, items, gstEnabled, onCreated, onError, onNotice } = props;
  const [customerId, setCustomerId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);

  function pickItem(idx: number, id: string) {
    const found = items.find((it) => it.id === id);
    setLines((prev) =>
      prev.map((l, i) =>
        i !== idx
          ? l
          : found
            ? {
                item_id: found.id,
                item_name: found.name,
                unit_code: found.unit_code || 'PCS',
                hsn_sac: found.hsn_sac || '',
                qty: l.qty || '1',
                priceRupees: (found.unit_price_paise / 100).toFixed(2),
                gstPct: String(found.gst_rate_bps / 100)
              }
            : { ...l, item_id: '' }
      )
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onError('');
    try {
      const apiItems = lines.map((l) => {
        const qtyNum = Number(l.qty);
        if (!Number.isFinite(qtyNum) || qtyNum <= 0) throw new Error('Quantity must be greater than 0');
        return {
          item_id: l.item_id || null,
          item_name: l.item_name.trim(),
          unit_code: l.unit_code || null,
          hsn_sac: l.hsn_sac || null,
          quantity_milli: Math.round(qtyNum * 1000),
          unit_price_paise: parseRupeesInput(l.priceRupees),
          gst_rate_bps: gstEnabled ? Math.round(Number(l.gstPct || '0') * 100) : 0
        };
      });

      if (kind === 'quotation') {
        await api.createQuotation({
          customer_id: customerId || null,
          issue_date: date,
          notes,
          items: apiItems
        });
        onNotice('Quotation created.');
      } else {
        await api.createInvoice({
          customer_id: customerId || null,
          invoice_date: date,
          notes,
          items: apiItems
        });
        onNotice('Invoice created.');
      }
      setLines([emptyLine()]);
      setNotes('');
      await onCreated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create document');
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
      <h2 className="text-base font-semibold">
        {kind === 'quotation' ? 'New Quotation' : 'New Sales Invoice'}
      </h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Walk-in Customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.customer_name}</option>)}
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="space-y-2">
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <select value={l.item_id} onChange={(e) => pickItem(idx, e.target.value)} className="md:col-span-3 rounded-md border border-slate-300 px-2 py-1.5 text-xs">
                <option value="">Custom Item</option>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
              </select>
              <input required placeholder="Item name *" value={l.item_name} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))} className="md:col-span-3 rounded-md border border-slate-300 px-2 py-1.5 text-xs" />
              <input required placeholder="Qty" value={l.qty} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))} className="md:col-span-2 rounded-md border border-slate-300 px-2 py-1.5 text-xs" />
              <input required placeholder="Rate ₹" value={l.priceRupees} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, priceRupees: e.target.value } : x)))} className="md:col-span-2 rounded-md border border-slate-300 px-2 py-1.5 text-xs" />
              {gstEnabled && (
                <select value={l.gstPct} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, gstPct: e.target.value } : x)))} className="md:col-span-1 rounded-md border border-slate-300 px-1 py-1.5 text-xs">
                  <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option>
                </select>
              )}
              <button
                type="button"
                disabled={lines.length === 1}
                onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                className="md:col-span-1 text-xs text-rose-600 hover:underline disabled:opacity-30"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => setLines((p) => [...p, emptyLine()])} className="px-3 py-1.5 rounded-md border border-slate-300 text-xs hover:bg-slate-100">
            + Add Line
          </button>
          <button type="submit" className="px-4 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700">
            {kind === 'quotation' ? 'Create Quotation' : 'Create Invoice'}
          </button>
        </div>
      </form>
    </section>
  );
}

export function QuotationsView(props: {
  quotations: QuotationRecord[];
  customers: CustomerRecord[];
  items: ItemRecord[];
  gstEnabled: boolean;
  onChanged: () => Promise<void>;
  onPrint: (id: string) => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  return (
    <div className="space-y-5">
      <DocumentComposer kind="quotation" customers={props.customers} items={props.items} gstEnabled={props.gstEnabled} onCreated={props.onChanged} onError={props.onError} onNotice={props.onNotice} />
      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold mb-3">Quotations ({props.quotations.length})</h2>
        {props.quotations.length === 0 ? <p className="text-sm text-slate-500">No quotations yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Number</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {props.quotations.map((q) => (
                  <tr key={q.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-mono text-xs">{q.quotation_number}</td>
                    <td className="py-2 pr-3">{q.customer_name_snapshot}</td>
                    <td className="py-2 pr-3 text-slate-600">{q.issue_date}</td>
                    <td className="py-2 pr-3 uppercase text-xs font-medium">{q.status}</td>
                    <td className="py-2 pr-3 text-right font-medium">{formatINR(q.total_paise)}</td>
                    <td className="py-2 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => props.onPrint(q.id)} className="text-xs text-slate-700 hover:underline">Print</button>
                      {q.status !== 'converted' && q.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.convertQuotation(q.id);
                              props.onNotice('Converted quotation to sales invoice.');
                              await props.onChanged();
                            } catch (err) {
                              props.onError(err instanceof Error ? err.message : 'Conversion failed');
                            }
                          }}
                          className="text-xs text-emerald-700 hover:underline"
                        >
                          Convert to Invoice
                        </button>
                      )}
                      {q.status !== 'converted' && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Delete quotation ${q.quotation_number}?`)) return;
                            try {
                              await api.deleteQuotation(q.id);
                              props.onNotice('Quotation deleted.');
                              await props.onChanged();
                            } catch (err) {
                              props.onError(err instanceof Error ? err.message : 'Delete failed');
                            }
                          }}
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      )}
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

export function InvoicesView(props: {
  invoices: InvoiceRecord[];
  customers: CustomerRecord[];
  items: ItemRecord[];
  gstEnabled: boolean;
  onChanged: () => Promise<void>;
  onPrint: (id: string) => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  return (
    <div className="space-y-5">
      <DocumentComposer kind="invoice" customers={props.customers} items={props.items} gstEnabled={props.gstEnabled} onCreated={props.onChanged} onError={props.onError} onNotice={props.onNotice} />
      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold mb-3">Sales Invoices ({props.invoices.length})</h2>
        {props.invoices.length === 0 ? <p className="text-sm text-slate-500">No invoices yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3">Number</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 pr-3 text-right">Balance</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {props.invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-mono text-xs">{inv.invoice_number}</td>
                    <td className="py-2 pr-3">{inv.customer_name_snapshot}</td>
                    <td className="py-2 pr-3 text-slate-600">{inv.invoice_date}</td>
                    <td className="py-2 pr-3 uppercase text-xs font-medium">{inv.status}</td>
                    <td className="py-2 pr-3 text-right font-medium">{formatINR(inv.total_paise)}</td>
                    <td className="py-2 pr-3 text-right">{formatINR(inv.balance_due_paise)}</td>
                    <td className="py-2 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => props.onPrint(inv.id)} className="text-xs text-blue-600 hover:underline">Print A4</button>
                      {inv.status !== 'cancelled' && inv.amount_paid_paise === 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Cancel invoice ${inv.invoice_number}?`)) return;
                            try {
                              await api.cancelInvoice(inv.id);
                              props.onNotice('Invoice cancelled.');
                              await props.onChanged();
                            } catch (err) {
                              props.onError(err instanceof Error ? err.message : 'Cancel failed');
                            }
                          }}
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Cancel
                        </button>
                      )}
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

export function PaymentsView(props: {
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  onChanged: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const openInvoices = props.invoices.filter((i) => i.status !== 'cancelled' && i.balance_due_paise > 0);
  const [invoiceId, setInvoiceId] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [mode, setMode] = useState('upi');
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    props.onError('');
    try {
      await api.createPayment({
        invoice_id: invoiceId,
        amount_paise: parseRupeesInput(amountRupees),
        payment_mode: mode,
        reference_number: ref,
        payment_date: date
      });
      setAmountRupees('');
      setRef('');
      props.onNotice('Payment recorded.');
      await props.onChanged();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to record payment');
    }
  }

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h2 className="text-base font-semibold">Record Payment</h2>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <select required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className="md:col-span-2 rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select Open Invoice *</option>
            {openInvoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoice_number} — {inv.customer_name_snapshot} (Due {formatINR(inv.balance_due_paise)})
              </option>
            ))}
          </select>
          <input required placeholder="Amount (₹) *" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <select value={mode} onChange={(e) => setMode(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm">
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cheque">Cheque</option>
            <option value="card">Card</option>
            <option value="other">Other</option>
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Reference No. (optional)" value={ref} onChange={(e) => setRef(e.target.value)} className="md:col-span-3 rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" className="md:col-span-2 rounded-md bg-emerald-600 text-white py-2 text-sm font-medium hover:bg-emerald-700">
            Save Payment
          </button>
        </form>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold mb-3">Payment History ({props.payments.length})</h2>
        {props.payments.length === 0 ? <p className="text-sm text-slate-500">No payments recorded yet.</p> : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Invoice</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Mode</th>
                <th className="py-2 pr-3 text-right">Amount</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {props.payments.map((p) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3 text-slate-600">{p.payment_date}</td>
                  <td className="py-2 pr-3 font-mono text-xs">{p.invoice_number}</td>
                  <td className="py-2 pr-3">{p.customer_name_snapshot}</td>
                  <td className="py-2 pr-3 uppercase text-xs">{p.payment_mode}</td>
                  <td className="py-2 pr-3 text-right font-medium">{formatINR(p.amount_paise)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('Delete this payment record and recalculate invoice balance?')) return;
                        try {
                          await api.deletePayment(p.id);
                          props.onNotice('Payment deleted.');
                          await props.onChanged();
                        } catch (err) {
                          props.onError(err instanceof Error ? err.message : 'Delete failed');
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
        )}
      </section>
    </div>
  );
}
