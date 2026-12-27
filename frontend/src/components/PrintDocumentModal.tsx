import {
  formatINR,
  type BusinessProfile,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type DocLineItem,
  type InvoiceRecord,
  type QuotationRecord
} from '../api';
import { formatArea } from './SqftCalculator';

export function PrintDocumentModal(props: {
  kind: 'invoice' | 'quotation';
  doc: InvoiceRecord | QuotationRecord;
  items: DocLineItem[];
  measurements?: CalculatedMeasurementRecord[];
  materialEstimates?: CalculatedMaterialRecord[];
  business: BusinessProfile | null;
  onClose: () => void;
}) {
  const { kind, doc, items, measurements = [], materialEstimates = [], business, onClose } = props;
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
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center overflow-y-auto p-6 print-only-container">
      <div className="bg-white w-full max-w-3xl rounded-xl shadow-lg p-8 space-y-6 print-only-container">
        <div className="flex justify-end gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-1.5 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700"
          >
            Print A4
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-sm rounded-md border border-slate-300 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <div className="flex justify-between items-start border-b border-slate-300 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{bizName}</h2>
            {bizAddr && <p className="text-xs text-slate-600 mt-1">{bizAddr}</p>}
            {business?.phone && <p className="text-xs text-slate-600">Phone: {business.phone}</p>}
            {gstEnabled && bizGstin && <p className="text-xs font-medium text-slate-800 mt-1">GSTIN: {bizGstin}</p>}
          </div>
          <div className="text-right">
            <h3 className="text-lg font-semibold uppercase tracking-wide text-slate-800">
              {kind === 'invoice' ? (gstEnabled ? 'Tax Invoice' : 'Invoice') : 'Quotation'}
            </h3>
            <p className="text-sm font-mono mt-1">{docNumber}</p>
            <p className="text-xs text-slate-600">Date: {docDate}</p>
            <p className="text-xs uppercase font-medium text-slate-700 mt-1">Status: {doc.status}</p>
          </div>
        </div>

        <div className="text-sm">
          <p className="text-xs uppercase tracking-wide text-slate-500">Bill To</p>
          <p className="font-semibold text-slate-900">{doc.customer_name_snapshot}</p>
          {doc.customer_address_snapshot && <p className="text-xs text-slate-600">{doc.customer_address_snapshot}</p>}
          {doc.customer_phone_snapshot && <p className="text-xs text-slate-600">Phone: {doc.customer_phone_snapshot}</p>}
          {gstEnabled && doc.customer_gstin_snapshot && (
            <p className="text-xs text-slate-700">Customer GSTIN: {doc.customer_gstin_snapshot}</p>
          )}
        </div>

        {kind === 'quotation' && measurements.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Area Measurements</p>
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
          <div className="w-64 text-xs space-y-1">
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
            <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-1.5">
              <span>Grand Total</span><span>{formatINR(doc.total_paise)}</span>
            </div>
            {kind === 'invoice' && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Paid</span><span>{formatINR((doc as InvoiceRecord).amount_paid_paise)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Balance Due</span><span>{formatINR((doc as InvoiceRecord).balance_due_paise)}</span>
                </div>
              </>
            )}
          </div>
        </div>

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
            {doc.terms && <p><strong>Terms:</strong> {doc.terms}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
