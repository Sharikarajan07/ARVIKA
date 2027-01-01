import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { formatINR, type BusinessProfile, type InvoiceRecord, type PaymentRecord } from '../api';
import { useTheme } from '../contexts/ThemeContext';
import { getLocalDateString } from '../utils/formatters';

export interface SalesReportData {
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
}

export interface ReportPrintState {
  report: SalesReportData;
  sectionTab: 'sales' | 'payments' | 'outstanding';
  gstEnabled: boolean;
}

export function PrintReportModal(props: {
  state: ReportPrintState;
  business: BusinessProfile | null;
  onClose: () => void;
}) {
  const { state, business, onClose } = props;
  const { report, sectionTab, gstEnabled } = state;
  const { getLogoUrl, activeTokens } = useTheme();
  const logoUrl = getLogoUrl();
  const brandPrimary = activeTokens['--brand-primary'];
  const bizName = business?.business_name || 'ARVIKA Resin & Design';
  const bizAddr = [
    business?.address_line1,
    business?.address_line2,
    business?.city,
    business?.state,
    business?.pincode
  ]
    .filter(Boolean)
    .join(', ');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const totalOutstandingPaise = report.outstanding_invoices.reduce(
    (sum, inv) => sum + inv.balance_due_paise,
    0
  );

  const reportTitle =
    sectionTab === 'sales'
      ? 'Sales Invoices Report'
      : sectionTab === 'payments'
        ? 'Payments Collected Report'
        : 'Outstanding Receivables Report';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-start justify-center overflow-y-auto p-6 print-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={reportTitle}
        className="bg-white text-slate-900 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden print-only-container"
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: brandPrimary }} />

        <div className="p-8 space-y-6 print-sheet-body">
          {/* Non-print Toolbar */}
          <div className="flex items-center justify-between gap-2 no-print pb-2 border-b border-slate-200">
            <span className="text-xs font-medium text-slate-500">
              A4 Portrait Report Preview · White Paper Preserved
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                <Printer size={15} />
                <span>Print Report</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report print preview"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>
          </div>

          {/* Business & Report Header */}
          <div
            className="flex justify-between items-start gap-6 border-b-2 pb-5 print-avoid-break"
            style={{ borderColor: brandPrimary }}
          >
            <div className="flex items-start gap-4 min-w-0">
              {logoUrl && (
                <div className="w-28 h-16 flex items-center justify-center bg-white shrink-0">
                  <img src={logoUrl} alt={bizName} className="w-full h-full object-contain" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">{bizName}</h2>
                {bizAddr && <p className="text-xs text-slate-600 mt-1 max-w-md">{bizAddr}</p>}
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
                  {business?.phone && <p className="text-xs text-slate-600">Phone: {business.phone}</p>}
                  {business?.email && <p className="text-xs text-slate-600">Email: {business.email}</p>}
                </div>
                {gstEnabled && business?.gstin && (
                  <p className="text-xs font-semibold text-slate-900 mt-1">GSTIN: {business.gstin}</p>
                )}
              </div>
            </div>

            <div className="text-right shrink-0">
              <span
                className="inline-block text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded bg-slate-100 text-slate-900 border"
                style={{ borderColor: brandPrimary }}
              >
                {reportTitle}
              </span>
              <p className="text-xs font-medium text-slate-700 tabular-nums mt-2">
                {sectionTab === 'outstanding'
                  ? `All Time Open Invoices (As of ${getLocalDateString()})`
                  : `Period: ${report.from} to ${report.to}`}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                Generated: {getLocalDateString()}
              </p>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-4 gap-3 print-avoid-break">
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Period Invoices</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">{report.summary.invoice_count}</p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Period Sales</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
                {formatINR(report.summary.total_paise)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Collected ({report.payment_summary.payment_count})
              </p>
              <p className="text-base font-bold text-emerald-700 tabular-nums mt-1">
                {formatINR(report.payment_summary.total_collected_paise)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Open Receivables ({report.outstanding_invoices.length})
              </p>
              <p className="text-base font-bold text-amber-700 tabular-nums mt-1">
                {formatINR(totalOutstandingPaise)}
              </p>
            </div>
          </div>

          {/* GST Breakdown Strip */}
          {gstEnabled && (
            <div className="border border-slate-200 rounded-xl px-4 py-2.5 bg-slate-50 flex flex-wrap justify-between gap-4 text-xs tabular-nums print-avoid-break">
              <span>
                Taxable Value: <strong className="text-slate-900">{formatINR(report.summary.taxable_paise)}</strong>
              </span>
              <span>
                CGST: <strong className="text-slate-900">{formatINR(report.summary.cgst_paise)}</strong>
              </span>
              <span>
                SGST: <strong className="text-slate-900">{formatINR(report.summary.sgst_paise)}</strong>
              </span>
              <span>
                IGST: <strong className="text-slate-900">{formatINR(report.summary.igst_paise)}</strong>
              </span>
            </div>
          )}

          {/* Active Tab Data Table */}
          {sectionTab === 'sales' && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Sales Invoices ({report.invoices.length})
              </h3>
              {report.invoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 border border-slate-200 rounded-lg text-center">
                  No invoices recorded in this period.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-300 p-2 text-left">Invoice #</th>
                      <th className="border border-slate-300 p-2 text-left">Date</th>
                      <th className="border border-slate-300 p-2 text-left">Customer</th>
                      <th className="border border-slate-300 p-2 text-left">Status</th>
                      {gstEnabled && <th className="border border-slate-300 p-2 text-right">Taxable</th>}
                      {gstEnabled && <th className="border border-slate-300 p-2 text-right">GST</th>}
                      <th className="border border-slate-300 p-2 text-right">Total</th>
                      <th className="border border-slate-300 p-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.invoices.map((inv) => {
                      const gstTotal = inv.cgst_paise + inv.sgst_paise + inv.igst_paise;
                      return (
                        <tr key={inv.id}>
                          <td className="border border-slate-300 p-2 font-mono font-semibold">{inv.invoice_number}</td>
                          <td className="border border-slate-300 p-2 tabular-nums">{inv.invoice_date}</td>
                          <td className="border border-slate-300 p-2">{inv.customer_name_snapshot}</td>
                          <td className="border border-slate-300 p-2 uppercase">{inv.status}</td>
                          {gstEnabled && (
                            <td className="border border-slate-300 p-2 text-right tabular-nums">
                              {formatINR(inv.taxable_paise)}
                            </td>
                          )}
                          {gstEnabled && (
                            <td className="border border-slate-300 p-2 text-right tabular-nums">
                              {formatINR(gstTotal)}
                            </td>
                          )}
                          <td className="border border-slate-300 p-2 text-right font-semibold tabular-nums">
                            {formatINR(inv.total_paise)}
                          </td>
                          <td className="border border-slate-300 p-2 text-right tabular-nums">
                            {formatINR(inv.balance_due_paise)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {sectionTab === 'payments' && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Payments Collected ({report.payments.length})
              </h3>
              {report.payments.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 border border-slate-200 rounded-lg text-center">
                  No payments recorded in this period.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-300 p-2 text-left">Date</th>
                      <th className="border border-slate-300 p-2 text-left">Invoice #</th>
                      <th className="border border-slate-300 p-2 text-left">Customer</th>
                      <th className="border border-slate-300 p-2 text-left">Mode</th>
                      <th className="border border-slate-300 p-2 text-left">Reference</th>
                      <th className="border border-slate-300 p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="border border-slate-300 p-2 tabular-nums">{p.payment_date}</td>
                        <td className="border border-slate-300 p-2 font-mono font-semibold">{p.invoice_number}</td>
                        <td className="border border-slate-300 p-2">{p.customer_name_snapshot}</td>
                        <td className="border border-slate-300 p-2 uppercase">{p.payment_mode}</td>
                        <td className="border border-slate-300 p-2">{p.reference_number || '—'}</td>
                        <td className="border border-slate-300 p-2 text-right font-semibold tabular-nums">
                          {formatINR(p.amount_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {sectionTab === 'outstanding' && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                All Open / Outstanding Invoices ({report.outstanding_invoices.length})
              </h3>
              {report.outstanding_invoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 border border-slate-200 rounded-lg text-center">
                  No unpaid or partial invoices remaining.
                </p>
              ) : (
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="border border-slate-300 p-2 text-left">Invoice #</th>
                      <th className="border border-slate-300 p-2 text-left">Date</th>
                      <th className="border border-slate-300 p-2 text-left">Customer</th>
                      <th className="border border-slate-300 p-2 text-left">Status</th>
                      <th className="border border-slate-300 p-2 text-right">Total</th>
                      <th className="border border-slate-300 p-2 text-right">Paid</th>
                      <th className="border border-slate-300 p-2 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.outstanding_invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="border border-slate-300 p-2 font-mono font-semibold">{inv.invoice_number}</td>
                        <td className="border border-slate-300 p-2 tabular-nums">{inv.invoice_date}</td>
                        <td className="border border-slate-300 p-2">{inv.customer_name_snapshot}</td>
                        <td className="border border-slate-300 p-2 uppercase">{inv.status}</td>
                        <td className="border border-slate-300 p-2 text-right tabular-nums">{formatINR(inv.total_paise)}</td>
                        <td className="border border-slate-300 p-2 text-right tabular-nums">
                          {formatINR(inv.amount_paid_paise)}
                        </td>
                        <td className="border border-slate-300 p-2 text-right font-semibold tabular-nums">
                          {formatINR(inv.balance_due_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-[11px] text-slate-400">
            <span>Generated by {bizName}</span>
            <span>Offline Local SQLite Report</span>
          </div>
        </div>
      </div>
    </div>
  );
}
