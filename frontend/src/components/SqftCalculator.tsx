import { useState } from 'react';
import { Calculator, Plus, Ruler, Trash2 } from 'lucide-react';
import {
  api,
  type CalculatedMaterialRecord,
  type CalculatedMeasurementRecord,
  type MaterialEstimateInputDto,
  type MeasurementInputDto
} from '../api';
import { Button } from './ui/Primitives';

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
      ? props.initialMeasurements
      : [{ section_name: 'Hall', unit_mode: 'decimal_ft', length_ft: '', length_in: '0', width_ft: '', width_in: '0' }]
  );
  const [workItems, setWorkItems] = useState<WorkTemplate[]>(DEFAULT_WORK_ITEMS);
  const [materials, setMaterials] = useState<MaterialEstimateInputDto[]>(props.initialMaterials || []);
  const [preview, setPreview] = useState<{
    measurements: CalculatedMeasurementRecord[];
    totalAreaMilliSqft: number;
    materialEstimates: CalculatedMaterialRecord[];
  } | null>(null);
  const [calculating, setCalculating] = useState(false);

  async function runBackendCalculation(): Promise<{
    measurements: CalculatedMeasurementRecord[];
    totalAreaMilliSqft: number;
    materialEstimates: CalculatedMaterialRecord[];
  } | null> {
    props.onError('');
    setCalculating(true);
    try {
      const res = await api.calculateSqft({
        measurements: sections,
        material_estimates: materials.length > 0 ? materials : undefined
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

  async function handleGenerateLines() {
    const calc = await runBackendCalculation();
    if (!calc) return;

    const selected = workItems.filter((w) => w.selected);
    if (selected.length === 0) {
      props.onError('Select at least one epoxy flooring work item to generate quotation lines.');
      return;
    }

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

  return (
    <div
      className="rounded-xl border p-4 space-y-4"
      style={{
        backgroundColor: 'var(--surface-muted)',
        borderColor: 'var(--brand-primary)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
          >
            <Ruler size={16} strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Square-Feet &amp; Epoxy Flooring Calculator</h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Enter room dimensions (Decimal Feet or Feet &amp; Inches), choose applicable epoxy work items, and generate lines.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            setSections((p) => [
              ...p,
              { section_name: '', unit_mode: 'decimal_ft', length_ft: '', length_in: '0', width_ft: '', width_in: '0' }
            ])
          }
        >
          <Plus size={14} />
          <span>Add Room</span>
        </Button>
      </div>

      {/* Room Measurements */}
      <div className="space-y-2">
        {sections.map((s, idx) => (
          <div
            key={idx}
            className="themed-surface grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <input
              placeholder="Section (e.g. Hall)"
              value={s.section_name}
              onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, section_name: e.target.value } : x)))}
              className="themed-input md:col-span-3 rounded-md px-2.5 py-1.5 text-xs"
            />
            <select
              value={s.unit_mode}
              onChange={(e) =>
                setSections((p) =>
                  p.map((x, i) => (i === idx ? { ...x, unit_mode: e.target.value as 'decimal_ft' | 'ft_in' } : x))
                )
              }
              className="themed-input md:col-span-2 rounded-md px-2 py-1.5 text-xs"
            >
              <option value="decimal_ft">Decimal Feet</option>
              <option value="ft_in">Feet &amp; Inches</option>
            </select>

            {s.unit_mode === 'decimal_ft' ? (
              <>
                <input
                  placeholder="Length (ft)"
                  value={s.length_ft}
                  onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))}
                  className="themed-input md:col-span-2 rounded-md px-2.5 py-1.5 text-xs"
                />
                <input
                  placeholder="Width (ft)"
                  value={s.width_ft}
                  onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))}
                  className="themed-input md:col-span-2 rounded-md px-2.5 py-1.5 text-xs"
                />
              </>
            ) : (
              <>
                <div className="md:col-span-2 flex gap-1">
                  <input placeholder="L ft" value={s.length_ft} onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_ft: e.target.value } : x)))} className="themed-input w-1/2 rounded-md px-1.5 py-1.5 text-xs" />
                  <input placeholder="L in" value={s.length_in || ''} onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, length_in: e.target.value } : x)))} className="themed-input w-1/2 rounded-md px-1.5 py-1.5 text-xs" />
                </div>
                <div className="md:col-span-2 flex gap-1">
                  <input placeholder="W ft" value={s.width_ft} onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_ft: e.target.value } : x)))} className="themed-input w-1/2 rounded-md px-1.5 py-1.5 text-xs" />
                  <input placeholder="W in" value={s.width_in || ''} onChange={(e) => setSections((p) => p.map((x, i) => (i === idx ? { ...x, width_in: e.target.value } : x)))} className="themed-input w-1/2 rounded-md px-1.5 py-1.5 text-xs" />
                </div>
              </>
            )}

            <div className="md:col-span-2 text-xs text-right font-semibold">
              {preview?.measurements[idx] ? `${formatArea(preview.measurements[idx].area_milli_sqft)} sqft` : '—'}
            </div>
            <button
              type="button"
              disabled={sections.length === 1}
              onClick={() => setSections((p) => p.filter((_, i) => i !== idx))}
              className="md:col-span-1 hover:underline disabled:opacity-30 flex justify-end cursor-pointer"
              style={{ color: 'var(--status-danger)' }}
              title="Remove room"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={calculating} onClick={runBackendCalculation}>
          <Calculator size={14} />
          <span>{calculating ? 'Calculating...' : 'Calculate Total Area'}</span>
        </Button>
        {preview && (
          <p className="text-sm font-bold" style={{ color: 'var(--brand-primary)' }}>
            Total Measured Area: {formatArea(preview.totalAreaMilliSqft)} sqft
          </p>
        )}
      </div>

      {/* Epoxy Work Breakdown */}
      <div className="themed-surface border rounded-lg p-3 space-y-2" style={{ borderColor: 'var(--border-color)' }}>
        <p className="text-xs font-semibold">Select Applicable Epoxy Work Items &amp; Enter Rates</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {workItems.map((w, idx) => (
            <div key={w.key} className="flex items-center gap-2 text-xs border rounded-md p-2" style={{ borderColor: 'var(--border-color)' }}>
              <input
                type="checkbox"
                checked={w.selected}
                onChange={(e) => setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, selected: e.target.checked } : x)))}
              />
              <span className="flex-1 font-medium">{w.label}</span>
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{w.defaultUnit}</span>
              <input
                placeholder="Rate ₹"
                value={w.rateRupees}
                onChange={(e) => setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, rateRupees: e.target.value, selected: true } : x)))}
                className="themed-input w-20 rounded px-2 py-1 text-xs"
              />
              {props.gstEnabled && (
                <select
                  value={w.gstPct}
                  onChange={(e) => setWorkItems((p) => p.map((x, i) => (i === idx ? { ...x, gstPct: e.target.value } : x)))}
                  className="themed-input w-16 rounded px-1 py-1 text-xs"
                >
                  <option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option>
                </select>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Optional Material & Consumption Estimation */}
      <div className="themed-surface border rounded-lg p-3 space-y-2" style={{ borderColor: 'var(--border-color)' }}>
        <div className="flex justify-between items-center">
          <p className="text-xs font-semibold">Optional Material Consumption Estimate (Internal Reference)</p>
          <button
            type="button"
            onClick={() => setMaterials((p) => [...p, { material_name: '', unit_code: 'LTR', coverage_sqft_per_unit: '', notes: '' }])}
            className="text-xs font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--brand-primary)' }}
          >
            + Add Material
          </button>
        </div>
        {materials.map((m, idx) => (
          <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
            <input placeholder="Material (e.g. Primer)" value={m.material_name} onChange={(e) => setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, material_name: e.target.value } : x)))} className="themed-input md:col-span-4 rounded px-2 py-1 text-xs" />
            <input placeholder="Unit (LTR/KG)" value={m.unit_code} onChange={(e) => setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, unit_code: e.target.value } : x)))} className="themed-input md:col-span-2 rounded px-2 py-1 text-xs" />
            <input placeholder="Coverage (sqft/unit)" value={m.coverage_sqft_per_unit} onChange={(e) => setMaterials((p) => p.map((x, i) => (i === idx ? { ...x, coverage_sqft_per_unit: e.target.value } : x)))} className="themed-input md:col-span-3 rounded px-2 py-1 text-xs" />
            <div className="md:col-span-2 text-xs font-medium">
              {preview?.materialEstimates[idx]
                ? `Est: ${formatArea(preview.materialEstimates[idx].estimated_qty_milli)} ${preview.materialEstimates[idx].unit_code}`
                : '—'}
            </div>
            <button type="button" onClick={() => setMaterials((p) => p.filter((_, i) => i !== idx))} className="md:col-span-1 text-xs hover:underline text-right cursor-pointer" style={{ color: 'var(--status-danger)' }}>
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={handleGenerateLines}>
          Generate Quotation Line Items
        </Button>
      </div>
    </div>
  );
}
