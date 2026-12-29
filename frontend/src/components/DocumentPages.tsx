import { useState, type FormEvent } from 'react';
import { CreditCard, FileText, Plus, Printer, Receipt, Ruler } from 'lucide-react';
import {
  api,
  formatINR,
  parseRupeesInput,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type CustomerRecord,
  type InvoiceRecord,
  type ItemRecord,
  type MaterialEstimateInputDto,
  type MeasurementInputDto,
  type PaymentRecord,
  type QuotationRecord
} from '../api';
import { formatArea, SqftCalculator } from './SqftCalculator';
import { Badge, Button, Card, EmptyState, Input, Select } from './ui/Primitives';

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

function measurementRecordToInput(m: CalculatedMeasurementRecord): MeasurementInputDto {
  if (m.unit_mode === 'ft_in') {
    const lTotalIn = m.length_milli_in / 1000;
    const wTotalIn = m.width_milli_in / 1000;
    const lFt = Math.floor(lTotalIn / 12);
    const lIn = Number((lTotalIn - lFt * 12).toFixed(3));
    const wFt = Math.floor(wTotalIn / 12);
    const wIn = Number((wTotalIn - wFt * 12).toFixed(3));
    return {
      section_name: m.section_name,
      unit_mode: 'ft_in',
      length_ft: String(lFt),
      length_in: String(lIn),
      width_ft: String(wFt),
      width_in: String(wIn)
    };
  }
  return {
    section_name: m.section_name,
    unit_mode: 'decimal_ft',
    length_ft: String(Number((m.length_milli_in / 12000).toFixed(3))),
    length_in: '0',
    width_ft: String(Number((m.width_milli_in / 12000).toFixed(3))),
    width_in: '0'
  };
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'brand' | 'neutral' {
  switch (status) {
    case 'paid':
    case 'converted':
    case 'accepted':
      return 'success';
    case 'partial':
    case 'sent':
      return 'warning';
    case 'cancelled':
    case 'rejected':
      return 'danger';
    default:
      return 'brand';
  }
}

function DocumentComposer(props: {
  kind: 'quotation' | 'invoice';
  customers: CustomerRecord[];
  items: ItemRecord[];
  gstEnabled: boolean;
  editingQuotation?: {
    quotation: QuotationRecord;
    lines: DraftLine[];
    measurements: MeasurementInputDto[];
    materials: MaterialEstimateInputDto[];
    totalAreaMilliSqft: number;
  } | null;
  onCancelEdit?: () => void;
  onCreated: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { kind, customers, items, gstEnabled, editingQuotation, onCancelEdit, onCreated, onError, onNotice } = props;
  const [customerId, setCustomerId] = useState(editingQuotation?.quotation.customer_id || '');
  const [date, setDate] = useState(editingQuotation?.quotation.issue_date || new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState(editingQuotation?.quotation.notes || '');
  const [discountRupees, setDiscountRupees] = useState(
    editingQuotation ? (editingQuotation.quotation.discount_paise / 100).toFixed(2) : '0'
  );
  const [lines, setLines] = useState<DraftLine[]>(editingQuotation?.lines || [emptyLine()]);
  const [showCalc, setShowCalc] = useState(false);
  const [measurements, setMeasurements] = useState<MeasurementInputDto[]>(editingQuotation?.measurements || []);
  const [materials, setMaterials] = useState<MaterialEstimateInputDto[]>(editingQuotation?.materials || []);
  const [totalAreaMilliSqft, setTotalAreaMilliSqft] = useState<number>(editingQuotation?.totalAreaMilliSqft || 0);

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

      const discountPaise = parseRupeesInput(discountRupees || '0');

      if (kind === 'quotation') {
        const payload = {
          customer_id: customerId || null,
          issue_date: date,
          notes,
          discount_paise: discountPaise,
          items: apiItems,
          measurements: measurements.length > 0 ? measurements : undefined,
          material_estimates: measurements.length > 0 && materials.length > 0 ? materials : undefined
        };
        if (editingQuotation) {
          await api.updateQuotation(editingQuotation.quotation.id, payload);
          onNotice('Quotation updated.');
          onCancelEdit?.();
        } else {
          await api.createQuotation(payload);
          onNotice('Quotation created.');
        }
      } else {
        await api.createInvoice({
          customer_id: customerId || null,
          invoice_date: date,
          discount_paise: discountPaise,
          notes,
          items: apiItems
        });
        onNotice('Invoice created.');
      }
      setLines([emptyLine()]);
      setNotes('');
      setDiscountRupees('0');
      setMeasurements([]);
      setMaterials([]);
      setTotalAreaMilliSqft(0);
      setShowCalc(false);
      await onCreated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save document');
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">
          {kind === 'quotation'
            ? editingQuotation
              ? `Edit Quotation (${editingQuotation.quotation.quotation_number})`
              : 'New Quotation'
            : 'New Sales Invoice'}
        </h3>
        <div className="flex items-center gap-2">
          {kind === 'quotation' && (
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowCalc((v) => !v)}>
              <Ruler size={14} />
              <span>{showCalc ? 'Hide Square-Feet Calculator' : 'Square-Feet Calculator'}</span>
            </Button>
          )}
          {editingQuotation && onCancelEdit && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancelEdit}>
              Cancel Edit
            </Button>
          )}
        </div>
      </div>

      {kind === 'quotation' && showCalc && (
        <SqftCalculator
          gstEnabled={gstEnabled}
          initialMeasurements={measurements}
          initialMaterials={materials}
          onError={onError}
          onApply={(res) => {
            setMeasurements(res.measurements);
            setMaterials(res.materials);
            setTotalAreaMilliSqft(res.totalAreaMilliSqft);
            setLines(
              res.generatedLines.map((g) => ({
                item_id: '',
                item_name: g.item_name,
                unit_code: g.unit_code,
                hsn_sac: '',
                qty: g.qty,
                priceRupees: g.priceRupees,
                gstPct: g.gstPct
              }))
            );
            onNotice(`Generated ${res.generatedLines.length} line items for ${formatArea(res.totalAreaMilliSqft)} sqft.`);
          }}
        />
      )}

      {kind === 'quotation' && totalAreaMilliSqft > 0 && (
        <div
          className="text-xs rounded-lg px-3 py-2 border"
          style={{
            backgroundColor: 'var(--brand-primary-soft)',
            borderColor: 'var(--brand-primary)',
            color: 'var(--text-primary)'
          }}
        >
          Attached Room Measurements: <strong>{measurements.length}</strong> section(s) · Total Area:{' '}
          <strong>{formatArea(totalAreaMilliSqft)} sqft</strong>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">Walk-in Customer</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.customer_name}</option>)}
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Input placeholder="Discount (₹)" value={discountRupees} onChange={(e) => setDiscountRupees(e.target.value)} />
          <Input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="space-y-2">
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <select value={l.item_id} onChange={(e) => pickItem(idx, e.target.value)} className="themed-input md:col-span-2 rounded-lg px-2 py-1.5 text-xs">
                <option value="">Custom Item</option>
                {items.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
              </select>
              <input required placeholder="Item / Work description *" value={l.item_name} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))} className="themed-input md:col-span-3 rounded-lg px-2.5 py-1.5 text-xs" />
              <input placeholder="Unit" value={l.unit_code} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, unit_code: e.target.value } : x)))} className="themed-input md:col-span-1 rounded-lg px-2 py-1.5 text-xs" />
              <input required placeholder="Qty" value={l.qty} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))} className="themed-input md:col-span-2 rounded-lg px-2 py-1.5 text-xs" />
              <input required placeholder="Rate ₹" value={l.priceRupees} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, priceRupees: e.target.value } : x)))} className="themed-input md:col-span-2 rounded-lg px-2 py-1.5 text-xs" />
              {gstEnabled && (
                <select value={l.gstPct} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, gstPct: e.target.value } : x)))} className="themed-input md:col-span-1 rounded-lg px-1 py-1.5 text-xs">
                  <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option>
                </select>
              )}
              <button
                type="button"
                disabled={lines.length === 1}
                onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                className="md:col-span-1 text-xs hover:underline disabled:opacity-30 cursor-pointer"
                style={{ color: 'var(--status-danger)' }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setLines((p) => [...p, emptyLine()])}>
            <Plus size={14} />
            <span>Add Line</span>
          </Button>
          <Button type="submit" size="sm">
            {kind === 'quotation'
              ? editingQuotation
                ? 'Update Quotation'
                : 'Create Quotation'
              : 'Create Invoice'}
          </Button>
        </div>
      </form>
    </Card>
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
  const [editing, setEditing] = useState<{
    quotation: QuotationRecord;
    lines: DraftLine[];
    measurements: MeasurementInputDto[];
    materials: MaterialEstimateInputDto[];
    totalAreaMilliSqft: number;
  } | null>(null);

  async function startEdit(id: string) {
    props.onError('');
    try {
      const res = await api.getQuotation(id);
      setEditing({
        quotation: res.quotation,
        lines: res.items.map((l) => ({
          item_id: l.item_id || '',
          item_name: l.item_name_snapshot,
          unit_code: l.unit_code_snapshot || 'PCS',
          hsn_sac: l.hsn_sac_snapshot || '',
          qty: String(l.quantity_milli / 1000),
          priceRupees: (l.unit_price_paise / 100).toFixed(2),
          gstPct: String(l.gst_rate_bps / 100)
        })),
        measurements: (res.measurements || []).map(measurementRecordToInput),
        materials: (res.material_estimates || []).map((mat: CalculatedMaterialRecord) => ({
          material_name: mat.material_name,
          unit_code: mat.unit_code,
          coverage_sqft_per_unit: formatArea(mat.coverage_milli_sqft_per_unit),
          notes: mat.notes || ''
        })),
        totalAreaMilliSqft: res.quotation.total_area_milli_sqft || 0
      });
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to load quotation');
    }
  }

  return (
    <div className="space-y-5">
      <DocumentComposer
        key={editing?.quotation.id || 'new-qtn'}
        kind="quotation"
        customers={props.customers}
        items={props.items}
        gstEnabled={props.gstEnabled}
        editingQuotation={editing}
        onCancelEdit={() => setEditing(null)}
        onCreated={props.onChanged}
        onError={props.onError}
        onNotice={props.onNotice}
      />
      <Card>
        <h3 className="text-base font-semibold mb-3">Quotations ({props.quotations.length})</h3>
        {props.quotations.length === 0 ? (
          <EmptyState icon={<FileText size={18} />} title="No quotations yet" description="Create a quotation above using custom items or the Square-Feet Calculator." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 pr-3">Number</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3 text-right">Area</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Total</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {props.quotations.map((q) => (
                  <tr key={q.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 font-mono text-xs">{q.quotation_number}</td>
                    <td className="py-2.5 pr-3 font-medium">{q.customer_name_snapshot}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{q.issue_date}</td>
                    <td className="py-2.5 pr-3 text-right text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {q.total_area_milli_sqft ? `${formatArea(q.total_area_milli_sqft)} sqft` : '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(q.total_paise)}</td>
                    <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => props.onPrint(q.id)} className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                        <Printer size={12} />
                        <span>Print</span>
                      </button>
                      {q.status !== 'converted' && q.status !== 'cancelled' && (
                        <button type="button" onClick={() => startEdit(q.id)} className="text-xs font-medium hover:underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
                          Edit
                        </button>
                      )}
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
                          className="text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: 'var(--status-success)' }}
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
                          className="text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: 'var(--status-danger)' }}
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
      </Card>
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
      <Card>
        <h3 className="text-base font-semibold mb-3">Sales Invoices ({props.invoices.length})</h3>
        {props.invoices.length === 0 ? (
          <EmptyState icon={<Receipt size={18} />} title="No sales invoices yet" description="Create an invoice above or convert an existing quotation." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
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
                  <tr key={inv.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 font-mono text-xs">{inv.invoice_number}</td>
                    <td className="py-2.5 pr-3 font-medium">{inv.customer_name_snapshot}</td>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{inv.invoice_date}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold">{formatINR(inv.total_paise)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatINR(inv.balance_due_paise)}</td>
                    <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button type="button" onClick={() => props.onPrint(inv.id)} className="inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
                        <Printer size={12} />
                        <span>Print A4</span>
                      </button>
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
                          className="text-xs font-medium hover:underline cursor-pointer"
                          style={{ color: 'var(--status-danger)' }}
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
      </Card>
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
      <Card className="space-y-3">
        <h3 className="text-base font-semibold">Record Payment</h3>
        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2">
            <Select required value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
              <option value="">Select Open Invoice *</option>
              {openInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_number} — {inv.customer_name_snapshot} (Due {formatINR(inv.balance_due_paise)})
                </option>
              ))}
            </Select>
          </div>
          <Input required placeholder="Amount (₹) *" value={amountRupees} onChange={(e) => setAmountRupees(e.target.value)} />
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cheque">Cheque</option>
            <option value="card">Card</option>
            <option value="other">Other</option>
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="md:col-span-3">
            <Input placeholder="Reference No. (optional)" value={ref} onChange={(e) => setRef(e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <Button type="submit" className="w-full">Save Payment</Button>
          </div>
        </form>
      </Card>

      <Card>
        <h3 className="text-base font-semibold mb-3">Payment History ({props.payments.length})</h3>
        {props.payments.length === 0 ? (
          <EmptyState icon={<CreditCard size={18} />} title="No payments recorded" description="Select an unpaid or partial invoice above to record a payment." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b text-left text-xs" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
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
                  <tr key={p.id} className="border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-2.5 pr-3 text-xs" style={{ color: 'var(--text-secondary)' }}>{p.payment_date}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{p.invoice_number}</td>
                    <td className="py-2.5 pr-3">{p.customer_name_snapshot}</td>
                    <td className="py-2.5 pr-3"><Badge tone="neutral">{p.payment_mode}</Badge></td>
                    <td className="py-2.5 pr-3 text-right font-semibold" style={{ color: 'var(--status-success)' }}>{formatINR(p.amount_paise)}</td>
                    <td className="py-2.5 text-right">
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
