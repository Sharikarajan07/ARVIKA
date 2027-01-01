import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Download,
  FilePlus2,
  Plus,
  Printer,
  RotateCcw,
  Ruler,
  Trash2,
  X
} from 'lucide-react';
import {
  api,
  formatINR,
  parseRupeesInput,
  type BusinessProfile,
  type CalculatedMeasurementRecord,
  type MeasurementInputDto,
  type SqftPricingEstimate
} from '../api';
import { useTheme } from '../contexts/ThemeContext';
import { csvCell, getLocalDateString } from '../utils/formatters';
import { formatArea } from './SqftCalculator';
import { ConfirmDialog } from './ui/Modal';
import { Alert, Button, Card, Input, PageHeader, Select } from './ui/Primitives';

export interface StandaloneSheetPrintState {
  measurements: CalculatedMeasurementRecord[];
  totalAreaMilliSqft: number;
  rateRupees: string;
  discountRupees: string;
  applyGst: boolean;
  gstPct: string;
  isInterstate: boolean;
  pricing: SqftPricingEstimate | null;
}

const MAX_DIMENSION_FEET = 1_000_000;

const createBlankRow = (name = ''): MeasurementInputDto => ({
  section_name: name,
  unit_mode: 'decimal_ft',
  length_ft: '',
  length_in: '0',
  width_ft: '',
  width_in: '0',
  quantity: '1'
});

function isRowReady(r: MeasurementInputDto): boolean {
  if (!r.section_name.trim()) return false;
  if (!r.length_ft.trim() || !r.width_ft.trim()) return false;
  const qty = (r.quantity ?? '1').trim();
  if (!qty) return false;
  return true;
}

function validateDimensionBounds(rows: MeasurementInputDto[]): string | null {
  for (const r of rows) {
    const l = Number(r.length_ft);
    const w = Number(r.width_ft);
    const q = Number(r.quantity ?? '1');
    if (
      !Number.isFinite(l) ||
      !Number.isFinite(w) ||
      !Number.isFinite(q) ||
      l > MAX_DIMENSION_FEET ||
      w > MAX_DIMENSION_FEET ||
      q > MAX_DIMENSION_FEET
    ) {
      return `Dimensions and quantity for "${r.section_name || 'Room'}" must not exceed ${MAX_DIMENSION_FEET.toLocaleString('en-IN')}.`;
    }
  }
  return null;
}

export function PrintMeasurementSheetModal(props: {
  sheet: StandaloneSheetPrintState;
  business: BusinessProfile | null;
  onClose: () => void;
}) {
  const { sheet, business, onClose } = props;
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
        aria-label="Measurement sheet print preview"
        className="bg-white text-slate-900 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden print-only-container"
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: brandPrimary }} />
        <div className="p-8 space-y-6 print-sheet-body">
          <div className="flex items-center justify-between gap-2 no-print pb-2 border-b border-slate-200">
            <span className="text-xs font-medium text-slate-500">
              A4 Portrait Measurement Sheet · Standalone Estimate
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
              >
                <Printer size={15} />
                <span>Print Sheet</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close measurement sheet preview"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>
          </div>

          <div className="flex justify-between items-start gap-6 border-b-2 pb-5 print-avoid-break" style={{ borderColor: brandPrimary }}>
            <div className="flex items-start gap-4 min-w-0">
              {logoUrl && (
                <div className="w-32 h-20 flex items-center justify-center bg-white shrink-0">
                  <img src={logoUrl} alt={bizName} className="w-full h-full object-contain" />
                </div>
              )}
              <div>
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">{bizName}</h2>
                {bizAddr && <p className="text-xs text-slate-600 mt-1 max-w-sm">{bizAddr}</p>}
                {business?.phone && <p className="text-xs text-slate-600 mt-0.5">Phone: {business.phone}</p>}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className="inline-block text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded bg-slate-100 text-slate-900 border"
                style={{ borderColor: brandPrimary }}
              >
                Measurement Sheet
              </span>
              <p className="text-xs text-slate-600 tabular-nums mt-2">
                Date: {getLocalDateString()}
              </p>
              <p className="text-xs font-semibold text-slate-800 mt-1">
                {sheet.measurements.length} Section(s)
              </p>
            </div>
          </div>

          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-300 p-2 text-left">#</th>
                <th className="border border-slate-300 p-2 text-left">Room / Description</th>
                <th className="border border-slate-300 p-2 text-right">Length</th>
                <th className="border border-slate-300 p-2 text-right">Width</th>
                <th className="border border-slate-300 p-2 text-right">Qty</th>
                <th className="border border-slate-300 p-2 text-right">Area (sqft)</th>
              </tr>
            </thead>
            <tbody>
              {sheet.measurements.map((m, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 p-2 tabular-nums">{idx + 1}</td>
                  <td className="border border-slate-300 p-2 font-medium">{m.section_name}</td>
                  <td className="border border-slate-300 p-2 text-right tabular-nums">{m.length_display}</td>
                  <td className="border border-slate-300 p-2 text-right tabular-nums">{m.width_display}</td>
                  <td className="border border-slate-300 p-2 text-right tabular-nums">
                    {formatArea(m.quantity_milli || 1000)}
                  </td>
                  <td className="border border-slate-300 p-2 text-right font-semibold tabular-nums">
                    {formatArea(m.area_milli_sqft)} sqft
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={5} className="border border-slate-300 p-2 text-right">
                  Grand Total Area
                </td>
                <td className="border border-slate-300 p-2 text-right tabular-nums">
                  {formatArea(sheet.totalAreaMilliSqft)} sqft
                </td>
              </tr>
            </tbody>
          </table>

          {sheet.pricing && sheet.pricing.subtotal_paise > 0 && (
            <div className="flex justify-end print-avoid-break">
              <div className="w-80 text-xs space-y-1.5 border border-slate-200 rounded-xl p-4 bg-slate-50">
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-600">Rate per Sqft</span>
                  <span>{formatINR(parseRupeesInput(sheet.rateRupees || '0'))}</span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-600">Estimated Amount</span>
                  <span className="font-medium">{formatINR(sheet.pricing.subtotal_paise)}</span>
                </div>
                {sheet.pricing.discount_paise > 0 && (
                  <>
                    <div className="flex justify-between tabular-nums">
                      <span className="text-slate-600">Discount</span>
                      <span>-{formatINR(sheet.pricing.discount_paise)}</span>
                    </div>
                    <div className="flex justify-between tabular-nums border-t border-slate-200 pt-1">
                      <span className="text-slate-700 font-medium">Taxable Amount</span>
                      <span className="font-semibold text-slate-900">{formatINR(sheet.pricing.taxable_paise)}</span>
                    </div>
                  </>
                )}
                {sheet.pricing.gst_applied && sheet.pricing.cgst_paise > 0 && (
                  <div className="flex justify-between tabular-nums">
                    <span className="text-slate-600">CGST ({(Number(sheet.gstPct) / 2).toFixed(1)}%)</span>
                    <span>{formatINR(sheet.pricing.cgst_paise)}</span>
                  </div>
                )}
                {sheet.pricing.gst_applied && sheet.pricing.sgst_paise > 0 && (
                  <div className="flex justify-between tabular-nums">
                    <span className="text-slate-600">SGST ({(Number(sheet.gstPct) / 2).toFixed(1)}%)</span>
                    <span>{formatINR(sheet.pricing.sgst_paise)}</span>
                  </div>
                )}
                {sheet.pricing.gst_applied && sheet.pricing.igst_paise > 0 && (
                  <div className="flex justify-between tabular-nums">
                    <span className="text-slate-600">IGST ({sheet.gstPct}%)</span>
                    <span>{formatINR(sheet.pricing.igst_paise)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold border-t border-slate-300 pt-2 tabular-nums text-slate-900">
                  <span>Total Estimated Amount</span>
                  <span>{formatINR(sheet.pricing.total_paise)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-[11px] text-slate-400">
            <span>{bizName} · Standalone Area Estimate</span>
            <span>Not a Tax Invoice</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StandaloneSqftView(props: {
  gstEnabled: boolean;
  onUseInQuotation: (payload: {
    measurements: MeasurementInputDto[];
    rateRupees: string;
    discountRupees: string;
    gstPct: string;
  }) => void;
  onPrintSheet: (sheet: StandaloneSheetPrintState) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}) {
  const [rows, setRows] = useState<MeasurementInputDto[]>([createBlankRow('Hall')]);
  const [rateRupees, setRateRupees] = useState('');
  const [discountRupees, setDiscountRupees] = useState('');
  const [applyGst, setApplyGst] = useState(props.gstEnabled);
  const [gstPct, setGstPct] = useState(props.gstEnabled ? '18' : '0');
  const [isInterstate, setIsInterstate] = useState(false);

  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState('');
  const [result, setResult] = useState<{
    measurements: CalculatedMeasurementRecord[];
    byRowIndex: Record<number, CalculatedMeasurementRecord>;
    totalAreaMilliSqft: number;
    pricing: SqftPricingEstimate | null;
  } | null>(null);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const runCalculation = useCallback(
    async (silentIfIncomplete = false) => {
      props.onError('');
      setCalcError('');

      const readyEntries = rows
        .map((row, idx) => ({ row, idx }))
        .filter((entry) => isRowReady(entry.row));

      const targetEntries = silentIfIncomplete
        ? readyEntries
        : rows.map((row, idx) => ({ row, idx }));

      if (silentIfIncomplete && readyEntries.length === 0) {
        setResult(null);
        return null;
      }

      const boundsErr = validateDimensionBounds(targetEntries.map((e) => e.row));
      if (boundsErr) {
        setCalcError(boundsErr);
        return null;
      }

      let ratePaise = 0;
      let discountPaise = 0;
      try {
        ratePaise = parseRupeesInput(rateRupees || '0');
      } catch {
        const msg = 'Enter a valid non-negative price per square foot (at most 2 decimal places).';
        setCalcError(msg);
        return null;
      }
      try {
        discountPaise = parseRupeesInput(discountRupees || '0');
      } catch {
        const msg = 'Enter a valid non-negative discount amount (at most 2 decimal places).';
        setCalcError(msg);
        return null;
      }

      setCalculating(true);
      try {
        const res = await api.calculateSqft({
          measurements: targetEntries.map((e) => e.row),
          pricing:
            ratePaise > 0 || discountPaise > 0
              ? {
                  rate_per_sqft_paise: ratePaise,
                  discount_paise: discountPaise,
                  apply_gst: applyGst,
                  gst_rate_bps: applyGst ? Math.round(Number(gstPct || '0') * 100) : 0,
                  is_interstate: isInterstate
                }
              : undefined
        });

        const byRowIndex: Record<number, CalculatedMeasurementRecord> = {};
        targetEntries.forEach((entry, calcIdx) => {
          if (res.measurements[calcIdx]) {
            byRowIndex[entry.idx] = res.measurements[calcIdx];
          }
        });

        const next = {
          measurements: res.measurements,
          byRowIndex,
          totalAreaMilliSqft: res.total_area_milli_sqft,
          pricing: res.pricing
        };
        setResult(next);
        return next;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Measurement calculation failed';
        setCalcError(msg);
        if (!silentIfIncomplete) props.onError(msg);
        return null;
      } finally {
        setCalculating(false);
      }
    },
    [applyGst, discountRupees, gstPct, isInterstate, props, rateRupees, rows]
  );

  // Automatic debounced calculation over ready rows (adding a blank row preserves existing Grand Total)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (rows.some(isRowReady)) {
        void runCalculation(true);
      } else {
        setResult(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [rows, rateRupees, discountRupees, applyGst, gstPct, isInterstate, runCalculation]);

  function handleResetCalculator() {
    setRows([createBlankRow('Hall')]);
    setRateRupees('');
    setDiscountRupees('');
    setApplyGst(props.gstEnabled);
    setGstPct(props.gstEnabled ? '18' : '0');
    setIsInterstate(false);
    setResult(null);
    setCalcError('');
    props.onError('');
    props.onNotice('Square Feet Calculator reset.');
  }

  function handleClearMeasurements() {
    setRows([createBlankRow('Hall')]);
    setResult(null);
    setCalcError('');
    setConfirmClearOpen(false);
    props.onNotice('All room measurements cleared.');
  }

  async function handleExportCsv() {
    const computed = result || (await runCalculation(false));
    if (!computed) return;

    const lines: string[] = [];
    lines.push(
      ['#', 'Room / Description', 'Unit Mode', 'Length', 'Width', 'Quantity', 'Area (sqft)']
        .map(csvCell)
        .join(',')
    );
    computed.measurements.forEach((m, idx) => {
      lines.push(
        [
          idx + 1,
          m.section_name,
          m.unit_mode === 'ft_in' ? 'Feet & Inches' : 'Decimal Feet',
          m.length_display,
          m.width_display,
          formatArea(m.quantity_milli || 1000),
          formatArea(m.area_milli_sqft)
        ]
          .map(csvCell)
          .join(',')
      );
    });
    lines.push(['', 'Grand Total Area (sqft)', '', '', '', '', formatArea(computed.totalAreaMilliSqft)].map(csvCell).join(','));

    if (computed.pricing) {
      lines.push('');
      lines.push(['Rate per Sqft (INR)', (parseRupeesInput(rateRupees || '0') / 100).toFixed(2)].map(csvCell).join(','));
      lines.push(['Estimated Amount (INR)', (computed.pricing.subtotal_paise / 100).toFixed(2)].map(csvCell).join(','));
      lines.push(['Discount (INR)', (computed.pricing.discount_paise / 100).toFixed(2)].map(csvCell).join(','));
      lines.push(['Taxable Amount (INR)', (computed.pricing.taxable_paise / 100).toFixed(2)].map(csvCell).join(','));
      if (computed.pricing.gst_applied) {
        lines.push(['CGST (INR)', (computed.pricing.cgst_paise / 100).toFixed(2)].map(csvCell).join(','));
        lines.push(['SGST (INR)', (computed.pricing.sgst_paise / 100).toFixed(2)].map(csvCell).join(','));
        lines.push(['IGST (INR)', (computed.pricing.igst_paise / 100).toFixed(2)].map(csvCell).join(','));
      }
      lines.push(['Total Estimated Amount (INR)', (computed.pricing.total_paise / 100).toFixed(2)].map(csvCell).join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arvika-sqft-measurement-${getLocalDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    props.onNotice('Measurement sheet exported to CSV.');
  }

  async function handlePrintSheet() {
    const computed = result || (await runCalculation(false));
    if (!computed) return;
    props.onPrintSheet({
      measurements: computed.measurements,
      totalAreaMilliSqft: computed.totalAreaMilliSqft,
      rateRupees,
      discountRupees,
      applyGst,
      gstPct,
      isInterstate,
      pricing: computed.pricing
    });
  }

  async function handleUseInQuotation() {
    const readyRows = rows.filter(isRowReady);
    const targetRows = readyRows.length > 0 ? readyRows : rows;
    const computed = await runCalculation(readyRows.length > 0);
    if (!computed) return;
    props.onUseInQuotation({
      measurements: targetRows.map((r) => ({ ...r })),
      rateRupees: rateRupees.trim(),
      discountRupees: discountRupees.trim(),
      gstPct: applyGst ? gstPct : '0'
    });
  }

  const totalAreaText = result ? `${formatArea(result.totalAreaMilliSqft)} sqft` : '0 sqft';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Square Feet Calculator"
        subtitle="Calculate multi-room square footage (Length × Width × Qty) and optional pricing without creating any database quotation or invoice."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleExportCsv()}>
              <Download size={14} />
              <span>Export CSV</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => void handlePrintSheet()}>
              <Printer size={14} />
              <span>Print Sheet</span>
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleResetCalculator}>
              <RotateCcw size={14} />
              <span>Reset</span>
            </Button>
            <Button type="button" size="sm" onClick={() => void handleUseInQuotation()}>
              <FilePlus2 size={14} />
              <span>Use in Quotation</span>
            </Button>
          </div>
        }
      />

      {/* Prominent Grand Total Banner */}
      <div
        className="rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--sidebar-background)',
          color: 'var(--sidebar-text)',
          borderColor: 'var(--brand-primary)'
        }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
          >
            <Ruler size={22} strokeWidth={2} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--brand-champagne)' }}>
                Grand Total Measured Area
              </p>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase border"
                style={{
                  backgroundColor: 'var(--banner-pill-bg)',
                  color: 'var(--banner-pill-text)',
                  borderColor: 'var(--banner-pill-border)'
                }}
              >
                Standalone Workspace
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums mt-0.5" style={{ color: 'var(--brand-champagne)' }}>
              {totalAreaText}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--sidebar-muted)' }}>
              Formula: Area = Length × Width × Quantity · {rows.length} room entry row(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {result?.pricing && (
            <div className="text-right pr-3 border-r" style={{ borderColor: 'var(--sidebar-border)' }}>
              <p className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--sidebar-muted)' }}>
                Estimated Total
              </p>
              <p className="text-xl font-bold tabular-nums" style={{ color: 'var(--brand-champagne)' }}>
                {formatINR(result.pricing.total_paise)}
              </p>
            </div>
          )}
          <Button type="button" size="sm" disabled={calculating} onClick={() => void runCalculation(false)}>
            <Calculator size={14} />
            <span>{calculating ? 'Calculating...' : 'Calculate Now'}</span>
          </Button>
        </div>
      </div>

      {calcError && <Alert tone="danger">{calcError}</Alert>}

      <div className="grid grid-cols-1 2xl:grid-cols-12 gap-5 items-start">
        {/* Measurement Entry Table */}
        <Card className="2xl:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
            <div>
              <h3 className="text-base font-bold">Room &amp; Section Measurements</h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Supports Decimal Feet (e.g. 12.5 ft) or Feet &amp; Inches (e.g. 10 ft 6 in) with per-row quantity.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 size={14} style={{ color: 'var(--status-danger)' }} />
                <span style={{ color: 'var(--status-danger)' }}>Clear All</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRows((p) => [...p, createBlankRow(`Room ${p.length + 1}`)])}
              >
                <Plus size={14} />
                <span>Add Room</span>
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[660px]">
              <thead className="themed-thead">
                <tr>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider w-8">#</th>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider">Room / Description</th>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider w-36">Unit</th>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider w-32">Length</th>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider w-32">Width</th>
                  <th className="py-2.5 px-2.5 text-left text-xs font-semibold uppercase tracking-wider w-20">Qty</th>
                  <th className="py-2.5 px-2.5 text-right text-xs font-semibold uppercase tracking-wider w-28">Area</th>
                  <th className="py-2.5 px-2 text-right text-xs font-semibold uppercase tracking-wider w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => {
                  const rowCalc = result?.byRowIndex[idx];
                  return (
                    <tr key={idx} className="themed-row border-b" style={{ borderColor: 'var(--border-color)' }}>
                      <td className="py-2.5 px-2.5 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <input
                          aria-label={`Row ${idx + 1} room or description`}
                          placeholder="Room / section name"
                          value={r.section_name}
                          onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, section_name: e.target.value } : x)))}
                          className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-2.5">
                        <select
                          aria-label={`Row ${idx + 1} unit mode`}
                          value={r.unit_mode}
                          onChange={(e) =>
                            setRows((p) =>
                              p.map((x, i) =>
                                i === idx ? { ...x, unit_mode: e.target.value as 'decimal_ft' | 'ft_in' } : x
                              )
                            )
                          }
                          className="themed-input w-full rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="decimal_ft">Decimal Feet</option>
                          <option value="ft_in">Feet &amp; Inches</option>
                        </select>
                      </td>
                      {r.unit_mode === 'decimal_ft' ? (
                        <>
                          <td className="py-2.5 px-2.5">
                            <input
                              aria-label={`Row ${idx + 1} length in feet`}
                              placeholder="Length ft"
                              value={r.length_ft}
                              onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))}
                              className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-2.5">
                            <input
                              aria-label={`Row ${idx + 1} width in feet`}
                              placeholder="Width ft"
                              value={r.width_ft}
                              onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))}
                              className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-2.5">
                            <div className="flex gap-1">
                              <input
                                aria-label={`Row ${idx + 1} length feet`}
                                placeholder="ft"
                                value={r.length_ft}
                                onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))}
                                className="themed-input w-1/2 rounded-lg px-1.5 py-1.5 text-xs tabular-nums"
                              />
                              <input
                                aria-label={`Row ${idx + 1} length inches`}
                                placeholder="in"
                                value={r.length_in || ''}
                                onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, length_in: e.target.value } : x)))}
                                className="themed-input w-1/2 rounded-lg px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="flex gap-1">
                              <input
                                aria-label={`Row ${idx + 1} width feet`}
                                placeholder="ft"
                                value={r.width_ft}
                                onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))}
                                className="themed-input w-1/2 rounded-lg px-1.5 py-1.5 text-xs tabular-nums"
                              />
                              <input
                                aria-label={`Row ${idx + 1} width inches`}
                                placeholder="in"
                                value={r.width_in || ''}
                                onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, width_in: e.target.value } : x)))}
                                className="themed-input w-1/2 rounded-lg px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </div>
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-2.5">
                        <input
                          aria-label={`Row ${idx + 1} quantity`}
                          placeholder="1"
                          value={r.quantity ?? '1'}
                          onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                          className="themed-input w-full rounded-lg px-2 py-1.5 text-xs tabular-nums text-center"
                        />
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold tabular-nums text-xs">
                        {rowCalc ? (
                          <span style={{ color: 'var(--brand-secondary-text)' }}>
                            {formatArea(rowCalc.area_milli_sqft)} sqft
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          disabled={rows.length === 1}
                          onClick={() => setRows((p) => p.filter((_, i) => i !== idx))}
                          aria-label={`Remove room row ${idx + 1}`}
                          className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer"
                          style={{ color: 'var(--status-danger)' }}
                          title="Remove room row"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Optional Cost & Summary Sidebar Card */}
        <Card className="2xl:col-span-4 space-y-4">
          <div className="pb-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
            <h3 className="text-base font-bold">Cost &amp; Tax Estimator</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Optional rate, discount, and GST calculation. Nothing is saved to invoices or quotations.
            </p>
          </div>

          <div className="space-y-3">
            <Input
              label="Optional Price per Sqft (₹)"
              placeholder="e.g. 95.00"
              value={rateRupees}
              onChange={(e) => setRateRupees(e.target.value)}
            />
            <Input
              label="Optional Discount (₹)"
              placeholder="0.00"
              value={discountRupees}
              onChange={(e) => setDiscountRupees(e.target.value)}
            />

            <div className="rounded-xl border p-3 space-y-2.5" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}>
              <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
                <span>Include Optional GST</span>
                <input
                  type="checkbox"
                  checked={applyGst}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setApplyGst(checked);
                    if (checked && gstPct === '0') setGstPct('18');
                  }}
                />
              </label>
              {applyGst && (
                <div className="grid grid-cols-2 gap-2">
                  <Select label="GST Rate" value={gstPct} onChange={(e) => setGstPct(e.target.value)}>
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </Select>
                  <Select
                    label="Supply Type"
                    value={isInterstate ? 'inter' : 'intra'}
                    onChange={(e) => setIsInterstate(e.target.value === 'inter')}
                  >
                    <option value="intra">Intra (CGST+SGST)</option>
                    <option value="inter">Inter (IGST)</option>
                  </Select>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border p-4 space-y-2 text-xs" style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}>
            <div className="flex justify-between tabular-nums">
              <span style={{ color: 'var(--text-secondary)' }}>Total Measured Area</span>
              <span className="font-bold">{totalAreaText}</span>
            </div>
            <div className="flex justify-between tabular-nums">
              <span style={{ color: 'var(--text-secondary)' }}>Estimated Amount</span>
              <span className="font-semibold">
                {result?.pricing ? formatINR(result.pricing.subtotal_paise) : '₹0.00'}
              </span>
            </div>
            {result?.pricing && result.pricing.discount_paise > 0 && (
              <>
                <div className="flex justify-between tabular-nums">
                  <span style={{ color: 'var(--text-secondary)' }}>Discount</span>
                  <span>-{formatINR(result.pricing.discount_paise)}</span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span style={{ color: 'var(--text-secondary)' }}>Taxable Amount</span>
                  <span className="font-medium">{formatINR(result.pricing.taxable_paise)}</span>
                </div>
              </>
            )}
            {result?.pricing?.gst_applied && result.pricing.cgst_paise > 0 && (
              <>
                <div className="flex justify-between tabular-nums">
                  <span style={{ color: 'var(--text-secondary)' }}>CGST</span>
                  <span>{formatINR(result.pricing.cgst_paise)}</span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span style={{ color: 'var(--text-secondary)' }}>SGST</span>
                  <span>{formatINR(result.pricing.sgst_paise)}</span>
                </div>
              </>
            )}
            {result?.pricing?.gst_applied && result.pricing.igst_paise > 0 && (
              <div className="flex justify-between tabular-nums">
                <span style={{ color: 'var(--text-secondary)' }}>IGST</span>
                <span>{formatINR(result.pricing.igst_paise)}</span>
              </div>
            )}
            <div
              className="flex justify-between text-sm font-bold pt-2 border-t tabular-nums"
              style={{ borderColor: 'var(--border-color)', color: 'var(--brand-primary-text)' }}
            >
              <span>Total Estimated Amount</span>
              <span>{result?.pricing ? formatINR(result.pricing.total_paise) : '₹0.00'}</span>
            </div>
          </div>

          <Button type="button" className="w-full" onClick={() => void handleUseInQuotation()}>
            <span>Create Quotation with These Rooms</span>
            <ArrowRight size={15} />
          </Button>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Measurements"
        description="Remove all room rows and reset measurements back to a single blank entry?"
        confirmLabel="Clear Measurements"
        danger
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={handleClearMeasurements}
      />
    </div>
  );
}
