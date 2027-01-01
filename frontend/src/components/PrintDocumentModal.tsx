import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  formatINR,
  type BusinessProfile,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type DocLineItem,
  type InvoiceRecord,
  type PaymentRecord,
  type QuotationRecord
} from '../api';
import { useTheme } from '../contexts/ThemeContext';
import { formatArea } from './SqftCalculator';

export function PrintDocumentModal(props: {
  kind: 'invoice' | 'quotation';
  doc: InvoiceRecord | QuotationRecord;
  items: DocLineItem[];
  payments?: PaymentRecord[];
  measurements?: CalculatedMeasurementRecord[];
  materialEstimates?: CalculatedMaterialRecord[];
  business: BusinessProfile | null;
  onClose: () => void;
}) {
  const { kind, doc, items, payments = [], measurements = [], materialEstimates = [], business, onClose } = props;
  const { getLogoUrl, activeTokens } = useTheme();
  const [includeInternalMaterials, setIncludeInternalMaterials] = useState(false);
  const logoUrl = getLogoUrl();
  const brandPrimary = activeTokens['--brand-primary'];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const gstEnabled = doc.gst_enabled_snapshot === 1;
  const docNumber = kind === 'invoice' ? (doc as InvoiceRecord).invoice_number : (doc as QuotationRecord).quotation_number;
  const docDate = kind === 'invoice' ? (doc as InvoiceRecord).invoice_date : (doc as QuotationRecord).issue_date;
  const validUntil = kind === 'quotation' ? (doc as QuotationRecord).valid_until : null;
  const dueDate = kind === 'invoice' ? (doc as InvoiceRecord).due_date : null;
  const bizName = kind === 'invoice' ? (doc as InvoiceRecord).business_name_snapshot : (business?.business_name || 'ARVIKA Resin & Design');
  const bizGstin = kind === 'invoice' ? (doc as InvoiceRecord).business_gstin_snapshot : (gstEnabled ? business?.gstin : null);
  const bizAddr = kind === 'invoice'
    ? (doc as InvoiceRecord).business_address_snapshot
    : [business?.address_line1, business?.address_line2, business?.city, business?.state, business?.pincode].filter(Boolean).join(', ');
  const totalAreaMilli = kind === 'quotation' ? ((doc as QuotationRecord).total_area_milli_sqft || 0) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-start justify-center overflow-y-auto p-6 print-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Always white A4 paper background regardless of app dark mode */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${kind === 'invoice' ? 'Invoice' : 'Quotation'} ${docNumber} print preview`}
        className="bg-white text-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden print-only-container"
      >
        {/* Top Accent Rule */}
        <div className="h-1.5 w-full" style={{ backgroundColor: brandPrimary }} />

        <div className="p-8 space-y-6 print-sheet-body">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print pb-2 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-500">A4 Portrait Print Preview · White Paper Preserved</span>
              {kind === 'quotation' && materialEstimates.length > 0 && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeInternalMaterials}
                    onChange={(e) => setIncludeInternalMaterials(e.target.checked)}
                  />
                  <span>Include Internal Material Estimates</span>
                </label>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                <Printer size={15} />
                <span>Print A4</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close print preview"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Branded A4 Document Header */}
          <div className="flex justify-between items-start gap-6 border-b-2 pb-5 print-avoid-break" style={{ borderColor: brandPrimary }}>
            <div className="flex items-start gap-4 min-w-0">
              {logoUrl && (
                <div className="w-32 h-20 flex items-center justify-center bg-white shrink-0">
                  <img src={logoUrl} alt={bizName} className="w-full h-full object-contain" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">{bizName}</h2>
                {bizAddr && <p className="text-xs text-slate-600 mt-1 max-w-sm leading-relaxed">{bizAddr}</p>}
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                  {business?.phone && <p className="text-xs text-slate-600">Phone: {business.phone}</p>}
                  {business?.email && <p className="text-xs text-slate-600">Email: {business.email}</p>}
                </div>
                {gstEnabled && bizGstin && (
                  <p className="text-xs font-semibold text-slate-900 mt-1.5">GSTIN: {bizGstin}</p>
                )}
              </div>
            </div>

            <div className="text-right shrink-0">
              <span
                className="inline-block text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded bg-slate-100 text-slate-900 border"
                style={{ borderColor: brandPrimary }}
              >
                {kind === 'invoice' ? (gstEnabled ? 'Tax Invoice' : 'Invoice') : 'Quotation'}
              </span>
              <p className="text-base font-mono font-bold mt-2 text-slate-900">{docNumber}</p>
              <p className="text-xs text-slate-600 tabular-nums mt-0.5">Date: {docDate}</p>
              {validUntil && (
                <p className="text-xs text-slate-600 tabular-nums mt-0.5">Valid Until: {validUntil}</p>
              )}
              {dueDate && (
                <p className="text-xs text-slate-600 tabular-nums mt-0.5">Due Date: {dueDate}</p>
              )}
              <p className="text-[11px] uppercase font-semibold text-slate-700 mt-1">Status: {doc.status}</p>
            </div>
          </div>

          {/* Customer Block */}
          <div className="text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 print-avoid-break">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Bill To</p>
            <p className="font-bold text-slate-900 mt-1">{doc.customer_name_snapshot}</p>
            {doc.customer_address_snapshot && <p className="text-xs text-slate-600 mt-0.5">{doc.customer_address_snapshot}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
              {doc.customer_phone_snapshot && <p className="text-xs text-slate-600">Phone: {doc.customer_phone_snapshot}</p>}
              {gstEnabled && doc.customer_gstin_snapshot && (
                <p className="text-xs font-semibold text-slate-800">Customer GSTIN: {doc.customer_gstin_snapshot}</p>
              )}
            </div>
          </div>

          {/* Area Measurements */}
          {kind === 'quotation' && measurements.length > 0 && (() => {
            const hasMultiQty = measurements.some((m) => m.quantity_milli && m.quantity_milli !== 1000);
            return (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">Area Measurements</p>
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-300 p-2 text-left">Section</th>
                      <th className="border border-slate-300 p-2 text-right">Length</th>
                      <th className="border border-slate-300 p-2 text-right">Width</th>
                      {hasMultiQty && <th className="border border-slate-300 p-2 text-right">Qty</th>}
                      <th className="border border-slate-300 p-2 text-right">Area (sqft)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {measurements.map((m, idx) => (
                      <tr key={m.id || idx}>
                        <td className="border border-slate-300 p-2">{m.section_name}</td>
                        <td className="border border-slate-300 p-2 text-right tabular-nums">{m.length_display}</td>
                        <td className="border border-slate-300 p-2 text-right tabular-nums">{m.width_display}</td>
                        {hasMultiQty && (
                          <td className="border border-slate-300 p-2 text-right tabular-nums">
                            {formatArea(m.quantity_milli || 1000)}
                          </td>
                        )}
                        <td className="border border-slate-300 p-2 text-right font-medium tabular-nums">
                          {formatArea(m.area_milli_sqft)} sqft
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={hasMultiQty ? 4 : 3} className="border border-slate-300 p-2 text-right">
                        Total Measured Area
                      </td>
                      <td className="border border-slate-300 p-2 text-right tabular-nums">{formatArea(totalAreaMilli)} sqft</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })()}

          {/* Line Items */}
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-300 p-2.5 text-left">Item / Work Description</th>
                {gstEnabled && <th className="border border-slate-300 p-2.5 text-left">HSN/SAC</th>}
                <th className="border border-slate-300 p-2.5 text-right">Qty</th>
                <th className="border border-slate-300 p-2.5 text-right">Rate</th>
                {gstEnabled && <th className="border border-slate-300 p-2.5 text-right">GST %</th>}
                <th className="border border-slate-300 p-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((l, idx) => (
                <tr key={l.id || idx}>
                  <td className="border border-slate-300 p-2.5 font-medium text-slate-900">{l.item_name_snapshot}</td>
                  {gstEnabled && <td className="border border-slate-300 p-2.5">{l.hsn_sac_snapshot || '—'}</td>}
                  <td className="border border-slate-300 p-2.5 text-right tabular-nums">
                    {(l.quantity_milli / 1000).toString()} {l.unit_code_snapshot || ''}
                  </td>
                  <td className="border border-slate-300 p-2.5 text-right tabular-nums">{formatINR(l.unit_price_paise)}</td>
                  {gstEnabled && (
                    <td className="border border-slate-300 p-2.5 text-right tabular-nums">
                      {(l.gst_rate_bps / 100).toFixed(2)}%
                    </td>
                  )}
                  <td className="border border-slate-300 p-2.5 text-right font-semibold tabular-nums">
                    {formatINR(l.line_total_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Box */}
          <div className="flex justify-end print-avoid-break">
            <div className="w-80 text-xs space-y-1.5 border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex justify-between tabular-nums">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-medium">{formatINR(doc.subtotal_paise)}</span>
              </div>
              {doc.discount_paise > 0 && (
                <>
                  <div className="flex justify-between tabular-nums">
                    <span className="text-slate-600">Discount</span>
                    <span className="font-medium">-{formatINR(doc.discount_paise)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums border-t border-slate-200 pt-1">
                    <span className="text-slate-700 font-medium">Taxable Amount</span>
                    <span className="font-semibold text-slate-900">{formatINR(doc.taxable_paise)}</span>
                  </div>
                </>
              )}
              {gstEnabled && doc.cgst_paise > 0 && (
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-600">CGST</span>
                  <span className="font-medium">{formatINR(doc.cgst_paise)}</span>
                </div>
              )}
              {gstEnabled && doc.sgst_paise > 0 && (
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-600">SGST</span>
                  <span className="font-medium">{formatINR(doc.sgst_paise)}</span>
                </div>
              )}
              {gstEnabled && doc.igst_paise > 0 && (
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-600">IGST</span>
                  <span className="font-medium">{formatINR(doc.igst_paise)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-2 tabular-nums text-slate-900">
                <span>Grand Total</span>
                <span>{formatINR(doc.total_paise)}</span>
              </div>
              {kind === 'invoice' && (
                <>
                  <div className="flex justify-between text-slate-600 tabular-nums pt-1">
                    <span>Amount Paid</span>
                    <span>{formatINR((doc as InvoiceRecord).amount_paid_paise)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 tabular-nums">
                    <span>Balance Due</span>
                    <span>{formatINR((doc as InvoiceRecord).balance_due_paise)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {kind === 'invoice' && payments.length > 0 && (
            <div className="border-t border-slate-200 pt-3 text-xs text-slate-700 space-y-1 print-avoid-break">
              <p className="font-semibold text-slate-900">Payment History</p>
              <ul className="space-y-0.5">
                {payments.map((p) => (
                  <li key={p.id} className="tabular-nums">
                    {p.payment_date} · {p.payment_mode.toUpperCase()} · {formatINR(p.amount_paise)}
                    {p.reference_number ? ` (Ref: ${p.reference_number})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {kind === 'quotation' && includeInternalMaterials && materialEstimates.length > 0 && (
            <div className="border-t border-slate-200 pt-3 text-xs text-slate-600 print-avoid-break">
              <p className="font-semibold text-slate-800 mb-1">Material Consumption Estimate (Internal Reference)</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {materialEstimates.map((mat, idx) => (
                  <li key={mat.id || idx} className="tabular-nums">
                    {mat.material_name}: {formatArea(mat.estimated_qty_milli)} {mat.unit_code} (at{' '}
                    {formatArea(mat.coverage_milli_sqft_per_unit)} sqft/{mat.unit_code})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(doc.notes || doc.terms) && (
            <div className="border-t border-slate-200 pt-3 text-xs text-slate-600 space-y-1 print-avoid-break">
              {doc.notes && (
                <p>
                  <strong className="text-slate-800">Notes:</strong> {doc.notes}
                </p>
              )}
              {doc.terms && (
                <p>
                  <strong className="text-slate-800">Terms &amp; Conditions:</strong> {doc.terms}
                </p>
              )}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-[11px] text-slate-400">
            <span>Generated by {bizName}</span>
            <span>Offline Local SQLite Record</span>
          </div>
        </div>
      </div>
    </div>
  );
}
