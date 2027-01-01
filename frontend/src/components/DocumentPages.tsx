import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRightCircle,
  CreditCard,
  Edit3,
  FileText,
  Plus,
  Printer,
  Receipt,
  Ruler,
  Search,
  Trash2,
  XCircle
} from 'lucide-react';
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
import { getLocalDateString } from '../utils/formatters';
import { formatArea, SqftCalculator } from './SqftCalculator';
import { ConfirmDialog, Modal } from './ui/Modal';
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Select } from './ui/Primitives';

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
      width_in: String(wIn),
      quantity: formatArea(m.quantity_milli || 1000)
    };
  }
  return {
    section_name: m.section_name,
    unit_mode: 'decimal_ft',
    length_ft: String(Number((m.length_milli_in / 12000).toFixed(3))),
    length_in: '0',
    width_ft: String(Number((m.width_milli_in / 12000).toFixed(3))),
    width_in: '0',
    quantity: formatArea(m.quantity_milli || 1000)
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

/** UI-only draft estimate preview (pre-GST proportional discount). Server remains authoritative on save. */
function estimateDraftSummary(lines: DraftLine[], discountRupees: string, gstEnabled: boolean) {
  let subtotalPaise = 0;
  const lineBases: Array<{ base: number; gstBps: number }> = [];

  for (const l of lines) {
    const qtyNum = Number(l.qty);
    const qtyMilli = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.round(qtyNum * 1000) : 0;
    let ratePaise = 0;
    try {
      ratePaise = parseRupeesInput(l.priceRupees || '0');
    } catch {
      ratePaise = 0;
    }
    const base = Math.round((qtyMilli * ratePaise) / 1000);
    const gstBps = gstEnabled ? Math.round(Number(l.gstPct || '0') * 100) : 0;
    subtotalPaise += base;
    lineBases.push({ base, gstBps });
  }

  let discountPaise = 0;
  try {
    discountPaise = parseRupeesInput(discountRupees || '0');
  } catch {
    discountPaise = 0;
  }
  const appliedDiscount = Math.min(subtotalPaise, Math.max(0, discountPaise));
  const taxablePaise = Math.max(0, subtotalPaise - appliedDiscount);

  let taxPaise = 0;
  if (gstEnabled && subtotalPaise > 0) {
    for (const lb of lineBases) {
      if (lb.base <= 0 || lb.gstBps <= 0) continue;
      const lineDisc = Math.round((lb.base * appliedDiscount) / subtotalPaise);
      const lineTaxable = Math.max(0, lb.base - lineDisc);
      taxPaise += Math.round((lineTaxable * lb.gstBps) / 10000);
    }
  }

  return {
    subtotalPaise,
    discountPaise: appliedDiscount,
    taxablePaise,
    taxPaise,
    totalPaise: taxablePaise + taxPaise
  };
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
  editingInvoice?: {
    invoice: InvoiceRecord;
    lines: DraftLine[];
  } | null;
  prefillSqft?: {
    measurements: MeasurementInputDto[];
    totalAreaMilliSqft: number;
    rateRupees: string;
    discountRupees: string;
    gstPct: string;
  } | null;
  onCancel?: () => void;
  onCreated: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const { kind, customers, items, gstEnabled, editingQuotation, editingInvoice, prefillSqft, onCancel, onCreated, onError, onNotice } = props;
  const editingDoc = kind === 'quotation' ? editingQuotation?.quotation : editingInvoice?.invoice;
  const initialCustId = editingDoc?.customer_id || '';
  const initialSnapshotName =
    editingDoc && !editingDoc.customer_id ? editingDoc.customer_name_snapshot : '';

  const initialDate =
    kind === 'quotation'
      ? editingQuotation?.quotation.issue_date || getLocalDateString()
      : editingInvoice?.invoice.invoice_date || getLocalDateString();
  const initialValidUntil = kind === 'quotation' ? editingQuotation?.quotation.valid_until || '' : '';
  const initialDueDate = kind === 'invoice' ? editingInvoice?.invoice.due_date || '' : '';
  const initialNotes = editingDoc?.notes || '';
  const initialTerms = editingDoc?.terms || '';
  const initialDiscount =
    kind === 'quotation'
      ? editingQuotation
        ? (editingQuotation.quotation.discount_paise / 100).toFixed(2)
        : prefillSqft?.discountRupees || '0'
      : editingInvoice
        ? (editingInvoice.invoice.discount_paise / 100).toFixed(2)
        : '0';
  const initialLines =
    kind === 'quotation'
      ? editingQuotation?.lines ||
        (prefillSqft && prefillSqft.totalAreaMilliSqft > 0
          ? [
              {
                item_id: '',
                item_name: 'Flooring & Epoxy Work (Measured Area)',
                unit_code: 'SQFT',
                hsn_sac: '',
                qty: formatArea(prefillSqft.totalAreaMilliSqft),
                priceRupees: prefillSqft.rateRupees || '0',
                gstPct: gstEnabled ? prefillSqft.gstPct : '0'
              }
            ]
          : [emptyLine()])
      : editingInvoice?.lines || [emptyLine()];

  const [customerId, setCustomerId] = useState(initialCustId);
  const [snapshotName, setSnapshotName] = useState(initialSnapshotName);
  const [date, setDate] = useState(initialDate);
  const [validUntil, setValidUntil] = useState(initialValidUntil);
  const [dueDate, setDueDate] = useState(initialDueDate);
  const [notes, setNotes] = useState(initialNotes);
  const [terms, setTerms] = useState(initialTerms);
  const [discountRupees, setDiscountRupees] = useState(initialDiscount);
  const [lines, setLines] = useState<DraftLine[]>(initialLines);
  const [showCalc, setShowCalc] = useState(Boolean(prefillSqft && kind === 'quotation' && !editingQuotation));
  const [measurements, setMeasurements] = useState<MeasurementInputDto[]>(
    editingQuotation?.measurements || prefillSqft?.measurements || []
  );
  const [materials, setMaterials] = useState<MaterialEstimateInputDto[]>(editingQuotation?.materials || []);
  const [totalAreaMilliSqft, setTotalAreaMilliSqft] = useState<number>(
    editingQuotation?.totalAreaMilliSqft || prefillSqft?.totalAreaMilliSqft || 0
  );
  const [submitting, setSubmitting] = useState(false);

  const draftSummary = useMemo(
    () => estimateDraftSummary(lines, discountRupees, gstEnabled),
    [lines, discountRupees, gstEnabled]
  );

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
    setSubmitting(true);
    try {
      const apiItems = lines.map((l) => {
        const qtyNum = Number(l.qty);
        if (!Number.isFinite(qtyNum) || qtyNum <= 0) throw new Error('Quantity must be greater than 0');
        const qtyMilli = Math.round(qtyNum * 1000);
        if (qtyMilli < 1) throw new Error('Quantity must be at least 0.001');
        return {
          item_id: l.item_id || null,
          item_name: l.item_name.trim(),
          unit_code: l.unit_code || null,
          hsn_sac: l.hsn_sac || null,
          quantity_milli: qtyMilli,
          unit_price_paise: parseRupeesInput(l.priceRupees),
          gst_rate_bps: gstEnabled ? Math.round(Number(l.gstPct || '0') * 100) : 0
        };
      });

      const discountPaise = parseRupeesInput(discountRupees || '0');

      const walkInSnapshotPayload: Record<string, unknown> = {};
      if (!customerId) {
        const trimmedName = snapshotName.trim();
        if (trimmedName) {
          walkInSnapshotPayload.customerName = trimmedName;
        }
        if (editingDoc && !editingDoc.customer_id) {
          if (editingDoc.customer_phone_snapshot) {
            walkInSnapshotPayload.customerPhone = editingDoc.customer_phone_snapshot;
          }
          if (editingDoc.customer_email_snapshot) {
            walkInSnapshotPayload.customerEmail = editingDoc.customer_email_snapshot;
          }
          if (editingDoc.customer_address_snapshot) {
            walkInSnapshotPayload.customerAddress = editingDoc.customer_address_snapshot;
          }
          if (editingDoc.customer_gstin_snapshot) {
            walkInSnapshotPayload.customerGstin = editingDoc.customer_gstin_snapshot;
          }
          if (editingDoc.customer_state_code_snapshot) {
            walkInSnapshotPayload.customerStateCode = editingDoc.customer_state_code_snapshot;
          }
        }
      }

      if (kind === 'quotation') {
        const payload: Record<string, unknown> = {
          customer_id: customerId || null,
          ...walkInSnapshotPayload,
          issue_date: date,
          valid_until: validUntil || null,
          notes,
          terms: terms.trim() || null,
          discount_paise: discountPaise,
          items: apiItems,
          measurements: measurements.length > 0 ? measurements : undefined,
          material_estimates: measurements.length > 0 && materials.length > 0 ? materials : undefined
        };
        if (editingQuotation) {
          await api.updateQuotation(editingQuotation.quotation.id, payload);
          onNotice('Quotation updated.');
        } else {
          await api.createQuotation(payload);
          onNotice('Quotation created.');
        }
      } else {
        const payload: Record<string, unknown> = {
          customer_id: customerId || null,
          ...walkInSnapshotPayload,
          invoice_date: date,
          due_date: dueDate || null,
          discount_paise: discountPaise,
          notes,
          terms: terms.trim() || null,
          items: apiItems
        };
        if (editingInvoice) {
          await api.updateInvoice(editingInvoice.invoice.id, payload);
          onNotice('Invoice updated.');
        } else {
          await api.createInvoice(payload);
          onNotice('Invoice created.');
        }
      }
      setLines([emptyLine()]);
      setNotes('');
      setTerms('');
      setValidUntil('');
      setDueDate('');
      setDiscountRupees('0');
      setMeasurements([]);
      setMaterials([]);
      setTotalAreaMilliSqft(0);
      setShowCalc(false);
      await onCreated();
      onCancel?.();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save document');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
        <div>
          <h3 className="text-base font-bold">
            {kind === 'quotation'
              ? editingQuotation
                ? `Edit Quotation · ${editingQuotation.quotation.quotation_number}`
                : 'Create New Quotation'
              : editingInvoice
                ? `Edit Invoice · ${editingInvoice.invoice.invoice_number}`
                : 'Create New Sales Invoice'}
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {kind === 'quotation'
              ? 'Use catalog items, custom work lines, or the Square-Feet Calculator for epoxy flooring estimates.'
              : 'All amounts and applicable taxes are computed using backend integer-paise precision.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {kind === 'quotation' && (
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowCalc((v) => !v)}>
              <Ruler size={14} />
              <span>{showCalc ? 'Hide Sqft Calculator' : 'Square-Feet Calculator'}</span>
            </Button>
          )}
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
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
          className="text-xs rounded-xl px-4 py-2.5 border flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--brand-primary-soft)',
            borderColor: 'var(--brand-primary)',
            color: 'var(--text-primary)'
          }}
        >
          <span>
            Attached Room Measurements: <strong>{measurements.length}</strong> section(s) · Total Measured Area:{' '}
            <strong className="tabular-nums">{formatArea(totalAreaMilliSqft)} sqft</strong>
          </span>
          {!showCalc && (
            <button
              type="button"
              onClick={() => setShowCalc(true)}
              className="font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--brand-primary-text)' }}
            >
              Edit Rooms
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select label="Customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">
              {editingDoc && !editingDoc.customer_id && snapshotName
                ? `Snapshot: ${snapshotName}`
                : 'Walk-in Customer'}
            </option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.customer_name}
              </option>
            ))}
          </Select>
          {!customerId && (
            <Input
              label="Walk-in / Snapshot Name"
              placeholder="Walk-in Customer"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
            />
          )}
          <Input label="Document Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {kind === 'quotation' ? (
            <Input label="Valid Until (optional)" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          ) : (
            <Input label="Due Date (optional)" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          )}
          <Input
            label="Discount (₹)"
            placeholder="0.00"
            value={discountRupees}
            onChange={(e) => setDiscountRupees(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input label="Notes" placeholder="Optional reference or site note" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div>
            <label htmlFor={`doc-terms-${kind}`} className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              Terms &amp; Conditions (optional)
            </label>
            <textarea
              id={`doc-terms-${kind}`}
              rows={1}
              placeholder="Payment terms, validity, or warranty notes (defaults to business profile if blank)"
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="themed-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Line Items ({lines.length})
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={() => setLines((p) => [...p, emptyLine()])}>
              <Plus size={14} />
              <span>Add Line</span>
            </Button>
          </div>

          <div className="space-y-2">
            {lines.map((l, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center p-2.5 rounded-xl border"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}
              >
                <select
                  aria-label={`Line ${idx + 1} catalog item`}
                  value={l.item_id}
                  onChange={(e) => pickItem(idx, e.target.value)}
                  className="themed-input lg:col-span-2 rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="">Custom Item</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  aria-label={`Line ${idx + 1} item or work description`}
                  placeholder="Item / Work description *"
                  value={l.item_name}
                  onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, item_name: e.target.value } : x)))}
                  className="themed-input sm:col-span-2 lg:col-span-3 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  aria-label={`Line ${idx + 1} unit`}
                  placeholder="Unit"
                  value={l.unit_code}
                  onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, unit_code: e.target.value } : x)))}
                  className="themed-input lg:col-span-1 rounded-lg px-2 py-1.5 text-xs"
                />
                <input
                  required
                  aria-label={`Line ${idx + 1} quantity`}
                  placeholder="Qty"
                  value={l.qty}
                  onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x)))}
                  className="themed-input lg:col-span-2 rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                />
                <input
                  required
                  aria-label={`Line ${idx + 1} rate in rupees`}
                  placeholder="Rate ₹"
                  value={l.priceRupees}
                  onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, priceRupees: e.target.value } : x)))}
                  className="themed-input lg:col-span-2 rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                />
                {gstEnabled && (
                  <select
                    aria-label={`Line ${idx + 1} GST rate`}
                    value={l.gstPct}
                    onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, gstPct: e.target.value } : x)))}
                    className="themed-input lg:col-span-1 rounded-lg px-1.5 py-1.5 text-xs"
                  >
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                )}
                <div className="lg:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                    aria-label={`Remove line ${idx + 1}`}
                    className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer"
                    style={{ color: 'var(--status-danger)' }}
                    title="Remove line"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Pre-Save Draft Summary Footer */}
        <div
          className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}
        >
          <p style={{ color: 'var(--text-secondary)' }}>
            Draft Estimate (server calculates authoritative totals on save)
          </p>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              Subtotal: <strong style={{ color: 'var(--text-primary)' }}>{formatINR(draftSummary.subtotalPaise)}</strong>
            </span>
            {draftSummary.discountPaise > 0 && (
              <span>
                Discount: <strong style={{ color: 'var(--text-primary)' }}>-{formatINR(draftSummary.discountPaise)}</strong>
              </span>
            )}
            {gstEnabled && (
              <span>
                Est. GST: <strong style={{ color: 'var(--text-primary)' }}>{formatINR(draftSummary.taxPaise)}</strong>
              </span>
            )}
            <span className="text-sm font-bold" style={{ color: 'var(--brand-primary-text)' }}>
              Est. Total: {formatINR(draftSummary.totalPaise)}
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
          {onCancel && (
            <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : kind === 'quotation'
                ? editingQuotation
                  ? 'Update Quotation'
                  : 'Save Quotation'
                : editingInvoice
                  ? 'Update Invoice'
                  : 'Save Invoice'}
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
  initialSqftDraft?: {
    measurements: MeasurementInputDto[];
    totalAreaMilliSqft: number;
    rateRupees: string;
    discountRupees: string;
    gstPct: string;
  } | null;
  onClearSqftDraft?: () => void;
  onChanged: () => Promise<void>;
  onPrint: (id: string) => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [composerOpen, setComposerOpen] = useState(Boolean(props.initialSqftDraft));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [confirmDelete, setConfirmDelete] = useState<QuotationRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [busyDelete, setBusyDelete] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    quotation: QuotationRecord;
    lines: DraftLine[];
    measurements: MeasurementInputDto[];
    materials: MaterialEstimateInputDto[];
    totalAreaMilliSqft: number;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return props.quotations.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.quotation_number.toLowerCase().includes(q) ||
        item.customer_name_snapshot.toLowerCase().includes(q)
      );
    });
  }, [props.quotations, search, statusFilter]);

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
      setComposerOpen(true);
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to load quotation');
    }
  }

  async function handleStatusChange(q: QuotationRecord, nextStatus: string) {
    if (q.status === nextStatus) return;
    props.onError('');
    setBusyActionId(q.id);
    try {
      await api.updateQuotationStatus(q.id, nextStatus);
      props.onNotice(`Quotation ${q.quotation_number} marked as ${nextStatus}.`);
      await props.onChanged();
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setBusyActionId(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quotations"
        subtitle="Build customer quotes manually or with the room-by-room Square-Feet Calculator, print A4, and convert directly into invoices."
        actions={
          !composerOpen ? (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setComposerOpen(true);
              }}
            >
              <Plus size={15} />
              <span>New Quotation</span>
            </Button>
          ) : undefined
        }
      />

      {composerOpen && (
        <DocumentComposer
          key={editing?.quotation.id || (props.initialSqftDraft ? 'prefill-qtn' : 'new-qtn')}
          kind="quotation"
          customers={props.customers}
          items={props.items}
          gstEnabled={props.gstEnabled}
          editingQuotation={editing}
          prefillSqft={!editing ? props.initialSqftDraft : null}
          onCancel={() => {
            setEditing(null);
            setComposerOpen(false);
            props.onClearSqftDraft?.();
          }}
          onCreated={async () => {
            props.onClearSqftDraft?.();
            await props.onChanged();
          }}
          onError={props.onError}
          onNotice={props.onNotice}
        />
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Search quotation number or customer"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quotation # or customer..."
              className="themed-input w-full rounded-lg pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['all', 'draft', 'sent', 'accepted', 'rejected', 'converted'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer transition-colors"
                style={{
                  backgroundColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--surface-background)',
                  color: statusFilter === st ? 'var(--brand-primary-fg)' : 'var(--text-secondary)',
                  borderColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--border-color)'
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileText size={20} />}
            title={props.quotations.length === 0 ? 'No quotations yet' : 'No matching quotations'}
            description="Create a quotation using custom items or the epoxy Square-Feet Calculator."
            action={
              props.quotations.length === 0 ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setComposerOpen(true);
                  }}
                >
                  <Plus size={14} />
                  <span>Create First Quotation</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="themed-thead">
                <tr>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Number</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Customer</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Date</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Area</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Status</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Total</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((q) => {
                  const canModifyOrConvert = q.status !== 'converted' && q.status !== 'cancelled' && q.status !== 'rejected';
                  return (
                    <tr key={q.id} className="themed-row border-b" style={{ borderColor: 'var(--border-color)' }}>
                      <td className="py-3 px-3 font-mono text-xs font-semibold">{q.quotation_number}</td>
                      <td className="py-3 px-3 font-medium">{q.customer_name_snapshot}</td>
                      <td className="py-3 px-3 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        <p>{q.issue_date}</p>
                        {q.valid_until && <p className="text-[11px]">Valid: {q.valid_until}</p>}
                      </td>
                      <td className="py-3 px-3 text-right text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {q.total_area_milli_sqft ? `${formatArea(q.total_area_milli_sqft)} sqft` : '—'}
                      </td>
                      <td className="py-3 px-3">
                        {q.status === 'converted' ? (
                          <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                        ) : (
                          <select
                            aria-label={`Status for ${q.quotation_number}`}
                            value={q.status}
                            disabled={busyActionId === q.id}
                            onChange={(e) => void handleStatusChange(q, e.target.value)}
                            className="themed-input rounded-md px-2 py-1 text-xs font-semibold capitalize"
                          >
                            <option value="draft">Draft</option>
                            <option value="sent">Sent</option>
                            <option value="accepted">Accepted</option>
                            <option value="rejected">Rejected</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums">{formatINR(q.total_paise)}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button type="button" variant="ghost" size="sm" onClick={() => props.onPrint(q.id)}>
                            <Printer size={13} />
                            <span>Print</span>
                          </Button>
                          {canModifyOrConvert && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => startEdit(q.id)}>
                              <Edit3 size={13} />
                              <span>Edit</span>
                            </Button>
                          )}
                          {canModifyOrConvert && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={busyActionId === q.id}
                              onClick={async () => {
                                setBusyActionId(q.id);
                                try {
                                  await api.convertQuotation(q.id);
                                  props.onNotice('Converted quotation to sales invoice.');
                                  await props.onChanged();
                                } catch (err) {
                                  props.onError(err instanceof Error ? err.message : 'Conversion failed');
                                } finally {
                                  setBusyActionId(null);
                                }
                              }}
                            >
                              <ArrowRightCircle size={13} style={{ color: 'var(--status-success)' }} />
                              <span>{busyActionId === q.id ? 'Converting...' : 'Convert'}</span>
                            </Button>
                          )}
                          {q.status !== 'converted' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete quotation ${q.quotation_number}`}
                              onClick={() => {
                                setDeleteError('');
                                setConfirmDelete(q);
                              }}
                            >
                              <Trash2 size={13} style={{ color: 'var(--status-danger)' }} />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Quotation"
        description={`Delete quotation "${confirmDelete?.quotation_number}"? Existing invoices will not be affected.`}
        confirmLabel="Delete Quotation"
        danger
        busy={busyDelete}
        error={deleteError}
        onCancel={() => {
          setDeleteError('');
          setConfirmDelete(null);
        }}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setDeleteError('');
          setBusyDelete(true);
          try {
            await api.deleteQuotation(confirmDelete.id);
            props.onNotice('Quotation deleted.');
            setConfirmDelete(null);
            await props.onChanged();
          } catch (err) {
            setDeleteError(err instanceof Error ? err.message : 'Delete failed');
          } finally {
            setBusyDelete(false);
          }
        }}
      />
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
  const [composerOpen, setComposerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [confirmCancel, setConfirmCancel] = useState<InvoiceRecord | null>(null);
  const [cancelError, setCancelError] = useState('');
  const [busyCancel, setBusyCancel] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<{
    invoice: InvoiceRecord;
    lines: DraftLine[];
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return props.invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.customer_name_snapshot.toLowerCase().includes(q)
      );
    });
  }, [props.invoices, search, statusFilter]);

  async function startEditInvoice(id: string) {
    props.onError('');
    try {
      const res = await api.getInvoice(id);
      setEditingInvoice({
        invoice: res.invoice,
        lines: res.items.map((l) => ({
          item_id: l.item_id || '',
          item_name: l.item_name_snapshot,
          unit_code: l.unit_code_snapshot || 'PCS',
          hsn_sac: l.hsn_sac_snapshot || '',
          qty: String(l.quantity_milli / 1000),
          priceRupees: (l.unit_price_paise / 100).toFixed(2),
          gstPct: String(l.gst_rate_bps / 100)
        }))
      });
      setComposerOpen(true);
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to load invoice for editing');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales Invoices"
        subtitle="Manage customer billing, track receivable balances, edit unpaid invoices, and print GST-compliant A4 invoices."
        actions={
          !composerOpen ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingInvoice(null);
                setComposerOpen(true);
              }}
            >
              <Plus size={15} />
              <span>New Invoice</span>
            </Button>
          ) : undefined
        }
      />

      {composerOpen && (
        <DocumentComposer
          key={editingInvoice?.invoice.id || 'new-inv'}
          kind="invoice"
          customers={props.customers}
          items={props.items}
          gstEnabled={props.gstEnabled}
          editingInvoice={editingInvoice}
          onCancel={() => {
            setEditingInvoice(null);
            setComposerOpen(false);
          }}
          onCreated={props.onChanged}
          onError={props.onError}
          onNotice={props.onNotice}
        />
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Search invoice number or customer"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="themed-input w-full rounded-lg pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['all', 'unpaid', 'partial', 'paid', 'cancelled'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer transition-colors"
                style={{
                  backgroundColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--surface-background)',
                  color: statusFilter === st ? 'var(--brand-primary-fg)' : 'var(--text-secondary)',
                  borderColor: statusFilter === st ? 'var(--brand-primary)' : 'var(--border-color)'
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Receipt size={20} />}
            title={props.invoices.length === 0 ? 'No sales invoices yet' : 'No matching invoices'}
            description="Create a new invoice directly or convert an existing quotation."
            action={
              props.invoices.length === 0 ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingInvoice(null);
                    setComposerOpen(true);
                  }}
                >
                  <Plus size={14} />
                  <span>Create First Invoice</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="themed-thead">
                <tr>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Number</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Customer</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Date</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Status</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Total</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Balance Due</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr key={inv.id} className="themed-row border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-3 px-3 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                    <td className="py-3 px-3 font-medium">{inv.customer_name_snapshot}</td>
                    <td className="py-3 px-3 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      <p>{inv.invoice_date}</p>
                      {inv.due_date && <p className="text-[11px]">Due: {inv.due_date}</p>}
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums">{formatINR(inv.total_paise)}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{formatINR(inv.balance_due_paise)}</td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button type="button" variant="secondary" size="sm" onClick={() => props.onPrint(inv.id)}>
                          <Printer size={13} />
                          <span>Print A4</span>
                        </Button>
                        {inv.status === 'unpaid' && inv.amount_paid_paise === 0 && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => void startEditInvoice(inv.id)}>
                            <Edit3 size={13} />
                            <span>Edit</span>
                          </Button>
                        )}
                        {inv.status !== 'cancelled' && inv.amount_paid_paise === 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setCancelError('');
                              setConfirmCancel(inv);
                            }}
                          >
                            <XCircle size={13} style={{ color: 'var(--status-danger)' }} />
                            <span style={{ color: 'var(--status-danger)' }}>Cancel</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmCancel)}
        title="Cancel Invoice"
        description={`Mark invoice "${confirmCancel?.invoice_number}" as cancelled? Cancelled invoices cannot be uncancelled.`}
        confirmLabel="Cancel Invoice"
        danger
        busy={busyCancel}
        error={cancelError}
        onCancel={() => {
          setCancelError('');
          setConfirmCancel(null);
        }}
        onConfirm={async () => {
          if (!confirmCancel) return;
          setCancelError('');
          setBusyCancel(true);
          try {
            await api.cancelInvoice(confirmCancel.id);
            props.onNotice('Invoice cancelled.');
            setConfirmCancel(null);
            await props.onChanged();
          } catch (err) {
            setCancelError(err instanceof Error ? err.message : 'Cancel failed');
          } finally {
            setBusyCancel(false);
          }
        }}
      />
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
  const [modalOpen, setModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [mode, setMode] = useState('upi');
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(getLocalDateString());
  const [confirmDelete, setConfirmDelete] = useState<PaymentRecord | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [busyDelete, setBusyDelete] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return props.payments;
    return props.payments.filter(
      (p) =>
        (p.invoice_number || '').toLowerCase().includes(q) ||
        (p.customer_name_snapshot || '').toLowerCase().includes(q) ||
        (p.reference_number || '').toLowerCase().includes(q)
    );
  }, [props.payments, search]);

  function openPaymentModal() {
    setModalError('');
    setInvoiceId('');
    setAmountRupees('');
    setRef('');
    setMode('upi');
    setDate(getLocalDateString());
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (openInvoices.length === 0) return;
    props.onError('');
    setModalError('');
    setSaving(true);
    try {
      await api.createPayment({
        invoice_id: invoiceId,
        amount_paise: parseRupeesInput(amountRupees),
        payment_mode: mode,
        reference_number: ref,
        payment_date: date
      });
      setInvoiceId('');
      setAmountRupees('');
      setRef('');
      setModalOpen(false);
      props.onNotice('Payment recorded.');
      await props.onChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record payment';
      setModalError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments"
        subtitle="Record customer collections against open invoices and inspect payment history."
        actions={
          <Button size="sm" onClick={openPaymentModal}>
            <Plus size={15} />
            <span>Record Payment</span>
          </Button>
        }
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Search payments by invoice, customer, or reference"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer, or reference..."
              className="themed-input w-full rounded-lg pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {filtered.length} payment{filtered.length === 1 ? '' : 's'} · {openInvoices.length} open invoice{openInvoices.length === 1 ? '' : 's'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<CreditCard size={20} />}
            title={props.payments.length === 0 ? 'No payments recorded' : 'No matching payments'}
            description="Record a payment against any unpaid or partial sales invoice."
            action={
              openInvoices.length > 0 ? (
                <Button size="sm" onClick={openPaymentModal}>
                  <Plus size={14} />
                  <span>Record First Payment</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="themed-thead">
                <tr>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Date</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Invoice</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Customer</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Mode</th>
                  <th className="py-2.5 px-3 text-left text-xs font-semibold uppercase tracking-wider">Reference</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Amount</th>
                  <th className="py-2.5 px-3 text-right text-xs font-semibold uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="themed-row border-b" style={{ borderColor: 'var(--border-color)' }}>
                    <td className="py-3 px-3 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {p.payment_date}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs font-semibold">{p.invoice_number}</td>
                    <td className="py-3 px-3 font-medium">{p.customer_name_snapshot}</td>
                    <td className="py-3 px-3">
                      <Badge tone="secondary">{p.payment_mode}</Badge>
                    </td>
                    <td className="py-3 px-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {p.reference_number || '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums" style={{ color: 'var(--status-success)' }}>
                      {formatINR(p.amount_paise)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDeleteError('');
                          setConfirmDelete(p);
                        }}
                      >
                        <Trash2 size={13} style={{ color: 'var(--status-danger)' }} />
                        <span style={{ color: 'var(--status-danger)' }}>Delete</span>
                      </Button>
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
        title="Record Payment"
        subtitle="Apply a payment against an open invoice and update its balance automatically."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          {openInvoices.length === 0 && (
            <Alert tone="info">
              No unpaid or partial invoices are available. Create or convert an invoice first to record a payment.
            </Alert>
          )}
          {modalError && <Alert tone="danger">{modalError}</Alert>}
          <Select
            label="Open Invoice *"
            required
            disabled={openInvoices.length === 0}
            value={invoiceId}
            onChange={(e) => setInvoiceId(e.target.value)}
          >
            <option value="">Select Open Invoice...</option>
            {openInvoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoice_number} — {inv.customer_name_snapshot} (Due {formatINR(inv.balance_due_paise)})
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input
              label="Amount (₹) *"
              required
              disabled={openInvoices.length === 0}
              placeholder="e.g. 5000.00"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
            />
            <Select label="Payment Mode" disabled={openInvoices.length === 0} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cheque">Cheque</option>
              <option value="card">Card</option>
              <option value="other">Other</option>
            </Select>
            <Input
              label="Payment Date"
              type="date"
              disabled={openInvoices.length === 0}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <Input
              label="Reference No."
              disabled={openInvoices.length === 0}
              placeholder="Optional UTR / Cheque #"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || openInvoices.length === 0}>
              {saving ? 'Saving...' : 'Save Payment'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Payment Record"
        description={`Delete payment of ${confirmDelete ? formatINR(confirmDelete.amount_paise) : ''} for ${confirmDelete?.invoice_number} and recalculate its balance due?`}
        confirmLabel="Delete Payment"
        danger
        busy={busyDelete}
        error={deleteError}
        onCancel={() => {
          setDeleteError('');
          setConfirmDelete(null);
        }}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setDeleteError('');
          setBusyDelete(true);
          try {
            await api.deletePayment(confirmDelete.id);
            props.onNotice('Payment deleted.');
            setConfirmDelete(null);
            await props.onChanged();
          } catch (err) {
            setDeleteError(err instanceof Error ? err.message : 'Delete failed');
          } finally {
            setBusyDelete(false);
          }
        }}
      />
    </div>
  );
}
