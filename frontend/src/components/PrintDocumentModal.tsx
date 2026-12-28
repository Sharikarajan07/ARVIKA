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
  const logoUrl = getLogoUrl();
  const brandPrimary = activeTokens['--brand-primary'];

  const gstEnabled = doc.gst_enabled_snapshot === 1;
  const docNumber = kind === 'invoice' ? (doc as InvoiceRecord).invoice_number : (doc as QuotationRecord).quotation_number;
  const docDate = kind === 'invoice' ? (doc as InvoiceRecord).invoice_date : (doc as QuotationRecord).issue_date;
  const bizName = kind === 'invoice' ? (doc as InvoiceRecord).business_name_snapshot : (business?.business_name || 'ARVIKA Resin & Design');
  const bizGstin = kind === 'invoice' ? (doc as InvoiceRecord).business_gstin_snapshot : (gstEnabled ? business?.gstin : null);
  const bizAddr = kind === 'invoice'
    ? (doc as InvoiceRecord).business_address_snapshot
    : [business?.address_line1, business?.address_line2, business?.city, business?.state, business?.pincode].filter(Boolean).join(', ');
  const totalAreaMilli = kind === 'quotation' ? ((doc as QuotationRecord).total_area_milli_sqft || 0) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center overflow-y-auto p-6 print-only-container">
      {/* Always white paper background regardless of app dark mode */}
      <div className="bg-white text-slate-900 w-full max-w-3xl rounded-xl shadow-2xl p-8 space-y-6 print-only-container">
        <div className="flex justify-end gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg text-white cursor-pointer"
            style={{ backgroundColor: brandPrimary }}
          >
            <Printer size={15} />
            <span>Print A4</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>

        {/* Branded A4 Document Header */}
        <div className="flex justify-between items-start border-b-2 pb-4" style={{ borderColor: brandPrimary }}>
          <div className="flex items-start gap-3.5">
            {logoUrl && (
              <div className="w-16 h-16 rounded-lg border border-slate-200 p-1 flex items-center justify-center bg-white shrink-0">
                <img src={logoUrl} alt={bizName} className="max-w-full max-h-full object-contain" />
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-slate-900">{bizName}</h2>
              {bizAddr && <p className="text-xs text-slate-600 mt-0.5 max-w-sm">{bizAddr}</p>}
              {business?.phone && <p className="text-xs text-slate-600">Phone: {business.phone}</p>}
              {business?.email && <p className="text-xs text-slate-600">Email: {business.email}</p>}
              {gstEnabled && bizGstin && (
                <p className="text-xs font-semibold text-slate-800 mt-1">GSTIN: {bizGstin}</p>
              )}
            </div>
          </div>

          <div className="text-right">
            <h3
              className="text-lg font-bold uppercase tracking-wider"
              style={{ color: brandPrimary }}
            >
              {kind === 'invoice' ? (gstEnabled ? 'Tax Invoice' : 'Invoice') : 'Quotation'}
            </h3>
            <p className="text-sm font-mono font-semibold mt-1">{docNumber}</p>
            <p className="text-xs text-slate-600">Date: {docDate}</p>
            <p className="text-xs uppercase font-semibold text-slate-700 mt-1">Status: {doc.status}</p>
          </div>
        </div>

        <div className="text-sm bg-slate-50 border border-slate-200 rounded-lg p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bill To</p>
          <p className="font-semibold text-slate-900 mt-0.5">{doc.customer_name_snapshot}</p>
          {doc.customer_address_snapshot && <p className="text-xs text-slate-600">{doc.customer_address_snapshot}</p>}
          {doc.customer_phone_snapshot && <p className="text-xs text-slate-600">Phone: {doc.customer_phone_snapshot}</p>}
          {gstEnabled && doc.customer_gstin_snapshot && (
            <p className="text-xs text-slate-700 mt-0.5">Customer GSTIN: {doc.customer_gstin_snapshot}</p>
          )}
        </div>

        {kind === 'quotation' && measurements.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">Area Measurements</p>
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-1.5 text-left">Section</th>
                  <th className="border border-slate-300 p-1.5 text-right">Length</th>
                  <th className="border border-slate-300 p-1.5 text-right">Width</th>
                  <th className="border border-slate-300 p-1.5 text-right">Area (sqft)</th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((m, idx) => (
                  <tr key={m.id || idx}>
                    <td className="border border-slate-300 p-1.5">{m.section_name}</td>
                    <td className="border border-slate-300 p-1.5 text-right">{m.length_display}</td>
                    <td className="border border-slate-300 p-1.5 text-right">{m.width_display}</td>
                    <td className="border border-slate-300 p-1.5 text-right font-medium">{formatArea(m.area_milli_sqft)} sqft</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-semibold">
                  <td colSpan={3} className="border border-slate-300 p-1.5 text-right">Total Measured Area</td>
                  <td className="border border-slate-300 p-1.5 text-right">{formatArea(totalAreaMilli)} sqft</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <table className="w-full text-xs border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 p-2 text-left">Item / Work Description</th>
              {gstEnabled && <th className="border border-slate-300 p-2 text-left">HSN/SAC</th>}
              <th className="border border-slate-300 p-2 text-right">Qty</th>
              <th className="border border-slate-300 p-2 text-right">Rate</th>
              {gstEnabled && <th className="border border-slate-300 p-2 text-right">GST %</th>}
              <th className="border border-slate-300 p-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((l, idx) => (
              <tr key={l.id || idx}>
                <td className="border border-slate-300 p-2">{l.item_name_snapshot}</td>
                {gstEnabled && <td className="border border-slate-300 p-2">{l.hsn_sac_snapshot || '—'}</td>}
                <td className="border border-slate-300 p-2 text-right">
                  {(l.quantity_milli / 1000).toString()} {l.unit_code_snapshot || ''}
                </td>
                <td className="border border-slate-300 p-2 text-right">{formatINR(l.unit_price_paise)}</td>
                {gstEnabled && <td className="border border-slate-300 p-2 text-right">{(l.gst_rate_bps / 100).toFixed(2)}%</td>}
                <td className="border border-slate-300 p-2 text-right font-medium">{formatINR(l.line_total_paise)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-72 text-xs space-y-1.5 border border-slate-200 rounded-lg p-3 bg-slate-50">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(doc.subtotal_paise)}</span></div>
            {doc.discount_paise > 0 && (
              <div className="flex justify-between"><span>Discount</span><span>-{formatINR(doc.discount_paise)}</span></div>
            )}
            {gstEnabled && doc.cgst_paise > 0 && (
              <div className="flex justify-between"><span>CGST</span><span>{formatINR(doc.cgst_paise)}</span></div>
            )}
            {gstEnabled && doc.sgst_paise > 0 && (
              <div className="flex justify-between"><span>SGST</span><span>{formatINR(doc.sgst_paise)}</span></div>
            )}
            {gstEnabled && doc.igst_paise > 0 && (
              <div className="flex justify-between"><span>IGST</span><span>{formatINR(doc.igst_paise)}</span></div>
            )}
            <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1.5" style={{ color: brandPrimary }}>
              <span>Grand Total</span><span>{formatINR(doc.total_paise)}</span>
            </div>
            {kind === 'invoice' && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Amount Paid</span><span>{formatINR((doc as InvoiceRecord).amount_paid_paise)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Balance Due</span><span>{formatINR((doc as InvoiceRecord).balance_due_paise)}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {kind === 'invoice' && payments.length > 0 && (
          <div className="border-t border-slate-200 pt-3 text-xs text-slate-700 space-y-1">
            <p className="font-semibold">Payment History</p>
            <ul className="space-y-0.5">
              {payments.map((p) => (
                <li key={p.id}>
                  {p.payment_date} · {p.payment_mode.toUpperCase()} · {formatINR(p.amount_paise)}
                  {p.reference_number ? ` (Ref: ${p.reference_number})` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}

        {kind === 'quotation' && materialEstimates.length > 0 && (
          <div className="border-t border-slate-200 pt-3 text-xs text-slate-600">
            <p className="font-semibold text-slate-700 mb-1">Material Consumption Estimate (Reference)</p>
            <ul className="list-disc pl-5 space-y-0.5">
              {materialEstimates.map((mat, idx) => (
                <li key={mat.id || idx}>
                  {mat.material_name}: {formatArea(mat.estimated_qty_milli)} {mat.unit_code} (at {formatArea(mat.coverage_milli_sqft_per_unit)} sqft/{mat.unit_code})
                </li>
              ))}
            </ul>
          </div>
        )}

        {(doc.notes || doc.terms) && (
          <div className="border-t border-slate-200 pt-3 text-xs text-slate-600 space-y-1">
            {doc.notes && <p><strong>Notes:</strong> {doc.notes}</p>}
            {doc.terms && <p><strong>Terms &amp; Conditions:</strong> {doc.terms}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
