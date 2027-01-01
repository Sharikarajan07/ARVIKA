import { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, Layers, Package, Plus, Ruler, Trash2 } from 'lucide-react';
import {
  api,
  parseRupeesInput,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type MaterialEstimateInputDto,
  type MeasurementInputDto
} from '../api';
import { Badge, Button } from './ui/Primitives';

export interface GeneratedWorkLine {
  item_name: string;
  unit_code: string;
  qty: string;
  priceRupees: string;
  gstPct: string;
}

interface WorkTemplate {
  key: string;
  label: string;
  defaultUnit: 'SQFT' | 'JOB';
  selected: boolean;
  rateRupees: string;
  gstPct: string;
}

const DEFAULT_WORK_ITEMS: WorkTemplate[] = [
  { key: 'surface_prep', label: 'Surface preparation', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'grinding_cleaning', label: 'Grinding and cleaning', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'crack_filling', label: 'Crack filling and repairs', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'primer', label: 'Primer coating', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'base_coat', label: 'Base coat', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'colour_coat', label: 'Colour coat', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'decorative_flakes', label: 'Decorative flakes / finish', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'clear_coat', label: 'Clear coat / top coat', defaultUnit: 'SQFT', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'labour', label: 'Labour', defaultUnit: 'JOB', selected: false, rateRupees: '', gstPct: '0' },
  { key: 'additional', label: 'Additional materials and services', defaultUnit: 'JOB', selected: false, rateRupees: '', gstPct: '0' }
];

export function formatArea(milliSqft: number): string {
  const whole = Math.floor(milliSqft / 1000);
  const frac = String(milliSqft % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${whole}${frac ? '.' + frac : ''}`;
}

export function SqftCalculator(props: {
  gstEnabled: boolean;
  initialMeasurements?: MeasurementInputDto[];
  initialMaterials?: MaterialEstimateInputDto[];
  onApply: (result: {
    measurements: MeasurementInputDto[];
    calculatedMeasurements: CalculatedMeasurementRecord[];
    totalAreaMilliSqft: number;
    materials: MaterialEstimateInputDto[];
    calculatedMaterials: CalculatedMaterialRecord[];
    generatedLines: GeneratedWorkLine[];
  }) => void;
  onError: (msg: string) => void;
}) {
  const [sections, setSections] = useState<MeasurementInputDto[]>(
    props.initialMeasurements && props.initialMeasurements.length > 0
      ? props.initialMeasurements.map((m) => ({ ...m, quantity: m.quantity || '1' }))
      : [{ section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '', length_in: '0', width_ft: '', width_in: '0', quantity: '1' }]
  );
  const [workItems, setWorkItems] = useState<WorkTemplate[]>(DEFAULT_WORK_ITEMS);
  const [materials, setMaterials] = useState<MaterialEstimateInputDto[]>(props.initialMaterials || []);
  const [preview, setPreview] = useState<{
    measurements: CalculatedMeasurementRecord[];
    totalAreaMilliSqft: number;
    materialEstimates: CalculatedMaterialRecord[];
  } | null>(null);
  const [calculating, setCalculating] = useState(false);

  async function runBackendCalculation(
    customSections?: MeasurementInputDto[],
    customMaterials?: MaterialEstimateInputDto[]
  ): Promise<{
    measurements: CalculatedMeasurementRecord[];
    totalAreaMilliSqft: number;
    materialEstimates: CalculatedMaterialRecord[];
  } | null> {
    props.onError('');
    setCalculating(true);
    try {
      const targetSections = customSections || sections;
      const targetMaterials = customMaterials || materials;
      const res = await api.calculateSqft({
        measurements: targetSections,
        material_estimates: targetMaterials.length > 0 ? targetMaterials : undefined
      });
      const out = {
        measurements: res.measurements,
        totalAreaMilliSqft: res.total_area_milli_sqft,
        materialEstimates: res.material_estimates
      };
      setPreview(out);
      return out;
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Measurement calculation failed');
      return null;
    } finally {
      setCalculating(false);
    }
  }

  useEffect(() => {
    if (props.initialMeasurements && props.initialMeasurements.length > 0) {
      void runBackendCalculation(props.initialMeasurements, props.initialMaterials || []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleGenerateLines() {
    const selected = workItems.filter((w) => w.selected);
    if (selected.length === 0) {
      props.onError('Select at least one epoxy flooring work item to generate quotation lines.');
      return;
    }

    for (const w of selected) {
      const rawRate = w.rateRupees.trim();
      if (rawRate) {
        try {
          parseRupeesInput(rawRate);
        } catch {
          props.onError(`Enter a valid non-negative rate for "${w.label}".`);
          return;
        }
      }
    }

    const calc = await runBackendCalculation();
    if (!calc) return;

    const totalAreaStr = formatArea(calc.totalAreaMilliSqft);
    const generatedLines: GeneratedWorkLine[] = selected.map((w) => ({
      item_name: w.label,
      unit_code: w.defaultUnit,
      qty: w.defaultUnit === 'SQFT' ? totalAreaStr : '1',
      priceRupees: w.rateRupees.trim() || '0',
      gstPct: props.gstEnabled ? w.gstPct : '0'
    }));

    props.onApply({
      measurements: sections,
      calculatedMeasurements: calc.measurements,
      totalAreaMilliSqft: calc.totalAreaMilliSqft,
      materials,
      calculatedMaterials: calc.materialEstimates,
      generatedLines
    });
  }

  const selectedCount = workItems.filter((w) => w.selected).length;

  return (
    <div
      className="rounded-2xl border p-5 space-y-5"
      style={{
        backgroundColor: 'var(--surface-muted)',
        borderColor: 'var(--brand-primary)'
      }}
    >
      {/* Header + Total Area Summary Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary-text)' }}
          >
            <Ruler size={18} strokeWidth={1.85} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">Square-Feet &amp; Epoxy Flooring Calculator</h3>
              <Badge tone="secondary">Precision Area Engine</Badge>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Step 1: Measure rooms · Step 2: Select epoxy work items &amp; rates · Step 3: Optional material estimates
            </p>
          </div>
        </div>

        <div
          className="themed-surface rounded-xl border px-4 py-2 flex items-center gap-3"
          style={{ borderColor: preview ? 'var(--brand-secondary)' : 'var(--border-color)' }}
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              Total Measured Area
            </p>
            <p
              className="text-base font-bold tabular-nums"
              style={{ color: preview ? 'var(--brand-secondary-text)' : 'var(--text-primary)' }}
            >
              {preview ? `${formatArea(preview.totalAreaMilliSqft)} sqft` : 'Not calculated yet'}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={calculating} onClick={() => void runBackendCalculation()}>
            <Calculator size={14} />
            <span>{calculating ? 'Calculating...' : 'Calculate Area'}</span>
          </Button>
        </div>
      </div>

      {/* Step 1: Room Measurements */}
      <div className="themed-surface rounded-xl border p-4 space-y-3" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              1
            </span>
            <p className="text-xs font-semibold uppercase tracking-wider">Room &amp; Section Measurements</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              setSections((p) => [
                ...p,
                { section_name: '', unit_mode: 'decimal_ft', length_ft: '', length_in: '0', width_ft: '', width_in: '0', quantity: '1' }
              ])
            }
          >
            <Plus size={14} />
            <span>Add Room / Section</span>
          </Button>
        </div>

        <div className="space-y-2">
          {sections.map((s, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center p-2.5 rounded-xl border"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}
            >
              <div className="lg:col-span-2">
                <input
                  aria-label={`Room ${idx + 1} section name`}
                  placeholder="Section name (e.g. Hall)"
                  value={s.section_name}
                  onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, section_name: e.target.value } : x)))}
                  className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="lg:col-span-2">
                <select
                  aria-label={`Room ${idx + 1} unit mode`}
                  value={s.unit_mode}
                  onChange={(e) =>
                    setSections((p) =>
                      p.map((x, i) => (i === idx ? { ...x, unit_mode: e.target.value as 'decimal_ft' | 'ft_in' } : x))
                    )
                  }
                  className="themed-input w-full rounded-lg px-2 py-1.5 text-xs"
                >
                  <option value="decimal_ft">Decimal Feet</option>
                  <option value="ft_in">Feet &amp; Inches</option>
                </select>
              </div>

              {s.unit_mode === 'decimal_ft' ? (
                <>
                  <div className="lg:col-span-2">
                    <input
                      aria-label={`Room ${idx + 1} length in feet`}
                      placeholder="Length (ft)"
                      value={s.length_ft}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))}
                      className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <input
                      aria-label={`Room ${idx + 1} width in feet`}
                      placeholder="Width (ft)"
                      value={s.width_ft}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))}
                      className="themed-input w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="lg:col-span-2 flex gap-1.5">
                    <input
                      aria-label={`Room ${idx + 1} length feet`}
                      placeholder="L ft"
                      value={s.length_ft}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))}
                      className="themed-input w-1/2 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                    />
                    <input
                      aria-label={`Room ${idx + 1} length inches`}
                      placeholder="L in"
                      value={s.length_in || ''}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_in: e.target.value } : x)))}
                      className="themed-input w-1/2 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div className="lg:col-span-2 flex gap-1.5">
                    <input
                      aria-label={`Room ${idx + 1} width feet`}
                      placeholder="W ft"
                      value={s.width_ft}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))}
                      className="themed-input w-1/2 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                    />
                    <input
                      aria-label={`Room ${idx + 1} width inches`}
                      placeholder="W in"
                      value={s.width_in || ''}
                      onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_in: e.target.value } : x)))}
                      className="themed-input w-1/2 rounded-lg px-2 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </>
              )}

              <div className="lg:col-span-1">
                <input
                  aria-label={`Room ${idx + 1} quantity`}
                  placeholder="Qty"
                  title="Room quantity"
                  value={s.quantity ?? '1'}
                  onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                  className="themed-input w-full rounded-lg px-2 py-1.5 text-xs tabular-nums text-center"
                />
              </div>

              <div className="lg:col-span-2 text-xs text-right font-semibold tabular-nums">
                {preview?.measurements[idx] ? (
                  <span style={{ color: 'var(--brand-secondary-text)' }}>
                    {formatArea(preview.measurements[idx].area_milli_sqft)} sqft
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>— sqft</span>
                )}
              </div>
              <div className="lg:col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={sections.length === 1}
                  onClick={() => setSections((p) => p.filter((_, i) => i !== idx))}
                  aria-label={`Remove room ${idx + 1}`}
                  className="p-1.5 rounded-lg disabled:opacity-30 cursor-pointer"
                  style={{ color: 'var(--status-danger)' }}
                  title="Remove room"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Step 2: Epoxy Work Breakdown */}
      <div className="themed-surface rounded-xl border p-4 space-y-3" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              2
            </span>
            <p className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={13} />
              <span>Applicable Epoxy Work Breakdown &amp; Rates</span>
            </p>
          </div>
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {selectedCount} of {workItems.length} selected
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {workItems.map((w, idx) => (
            <label
              key={w.key}
              className="flex items-center gap-2.5 text-xs rounded-xl border p-2.5 transition-colors cursor-pointer"
              style={{
                borderColor: w.selected ? 'var(--brand-primary)' : 'var(--border-color)',
                backgroundColor: w.selected ? 'var(--brand-primary-soft)' : 'var(--surface-background)'
              }}
            >
              <input
                type="checkbox"
                checked={w.selected}
                onChange={(e) => setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, selected: e.target.checked } : x)))}
              />
              <span className="flex-1 font-medium">{w.label}</span>
              <Badge tone={w.defaultUnit === 'SQFT' ? 'brand' : 'neutral'}>{w.defaultUnit}</Badge>
              <input
                aria-label={`${w.label} rate in rupees`}
                placeholder="Rate ₹"
                value={w.rateRupees}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, rateRupees: e.target.value, selected: true } : x)))
                }
                className="themed-input w-24 rounded-lg px-2 py-1 text-xs tabular-nums"
              />
              {props.gstEnabled && (
                <select
                  aria-label={`${w.label} GST percentage`}
                  value={w.gstPct}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, gstPct: e.target.value } : x)))}
                  className="themed-input w-16 rounded-lg px-1.5 py-1 text-xs"
                >
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              )}
            </label>
          ))}
        </div>
      </div>

      {/* Step 3: Optional Material & Consumption Estimation */}
      <div className="themed-surface rounded-xl border p-4 space-y-3" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center"
              style={{ backgroundColor: 'var(--brand-secondary)', color: 'var(--brand-secondary-fg)' }}
            >
              3
            </span>
            <p className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Package size={13} />
              <span>Material Consumption Estimate</span>
            </p>
            <Badge tone="neutral">Internal Reference Only</Badge>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              setMaterials((p) => [...p, { material_name: '', unit_code: 'LTR', coverage_sqft_per_unit: '', notes: '' }])
            }
          >
            <Plus size={14} />
            <span>Add Material</span>
          </Button>
        </div>

        {materials.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Optional: add Primer, Base Coat, or Clear Coat coverage rates (sqft/unit) to estimate material quantities separately from customer billing. Inventory is not modified.
          </p>
        ) : (
          <div className="space-y-2">
            {materials.map((m, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center p-2 rounded-xl border"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}
              >
                <input
                  aria-label={`Material ${idx + 1} name`}
                  placeholder="Material (e.g. Primer)"
                  value={m.material_name}
                  onChange={(e) => setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, material_name: e.target.value } : x)))}
                  className="themed-input lg:col-span-4 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  aria-label={`Material ${idx + 1} unit code`}
                  placeholder="Unit (LTR/KG)"
                  value={m.unit_code}
                  onChange={(e) => setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, unit_code: e.target.value } : x)))}
                  className="themed-input lg:col-span-2 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  aria-label={`Material ${idx + 1} coverage sqft per unit`}
                  placeholder="Coverage (sqft/unit)"
                  value={m.coverage_sqft_per_unit}
                  onChange={(e) =>
                    setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, coverage_sqft_per_unit: e.target.value } : x)))
                  }
                  className="themed-input lg:col-span-3 rounded-lg px-2.5 py-1.5 text-xs tabular-nums"
                />
                <div className="lg:col-span-2 text-xs font-semibold tabular-nums text-right">
                  {preview?.materialEstimates[idx] ? (
                    <span style={{ color: 'var(--brand-secondary-text)' }}>
                      {formatArea(preview.materialEstimates[idx].estimated_qty_milli)} {preview.materialEstimates[idx].unit_code}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                  )}
                </div>
                <div className="lg:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setMaterials((p) => p.filter((_, i) => i !== idx))}
                    aria-label={`Remove material ${idx + 1}`}
                    className="p-1.5 rounded-lg cursor-pointer"
                    style={{ color: 'var(--status-danger)' }}
                    title="Remove material"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <CheckCircle2 size={14} style={{ color: 'var(--brand-secondary-text)' }} />
          <span>Generated lines remain editable before saving your quotation.</span>
        </p>
        <Button type="button" size="sm" disabled={calculating} onClick={handleGenerateLines}>
          <span>Generate {selectedCount > 0 ? `${selectedCount} ` : ''}Quotation Line Items</span>
        </Button>
      </div>
    </div>
  );
}
