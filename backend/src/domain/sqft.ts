import { divRoundHalfUp } from './money';

export type MeasurementUnitMode = 'decimal_ft' | 'ft_in';

export interface MeasurementInput {
  section_name: string;
  unit_mode: MeasurementUnitMode;
  // For decimal_ft: length_ft / width_ft (e.g. "12.5")
  // For ft_in: length_ft / length_in, width_ft / width_in
  length_ft: number | string;
  length_in?: number | string;
  width_ft: number | string;
  width_in?: number | string;
  quantity?: number | string;
}

export interface CalculatedMeasurement {
  section_name: string;
  unit_mode: MeasurementUnitMode;
  length_milli_in: number;
  width_milli_in: number;
  length_display: string;
  width_display: string;
  quantity_milli: number;
  area_milli_sqft: number;
  sort_order: number;
}

export interface MaterialEstimateInput {
  material_name: string;
  unit_code: string;
  coverage_sqft_per_unit: number | string;
  notes?: string | null;
}

export interface CalculatedMaterialEstimate {
  material_name: string;
  unit_code: string;
  coverage_milli_sqft_per_unit: number;
  estimated_qty_milli: number;
  notes: string | null;
}

const MILLI_INCHES_PER_INCH = 1000n;
const MILLI_INCHES_PER_FOOT = 12000n;
const SQ_MILLI_INCHES_PER_SQFT = 144_000_000n; // 12000 * 12000
const MAX_DIMENSION_FT = 1_000_000n;
const MAX_DIMENSION_MILLI_IN = MAX_DIMENSION_FT * MILLI_INCHES_PER_FOOT;
const MAX_QUANTITY_MILLI = 1_000_000_000n; // 1,000,000.000
const MAX_SAFE_MILLI = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Parses a non-negative decimal string with up to 3 decimal places into integer milli-units.
 */
export function parseDecimalToMilli(value: number | string, label: string): bigint {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite non-negative number`);
  }
  const str = typeof value === 'number' ? String(value) : value.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(str)) {
    throw new Error(`${label} must be a non-negative number with up to 3 decimal places`);
  }
  const [whole, frac = ''] = str.split('.');
  return BigInt(whole) * 1000n + BigInt(frac.padEnd(3, '0'));
}

function toMilliInches(
  unitMode: MeasurementUnitMode,
  ftVal: number | string,
  inVal: number | string | undefined,
  label: string
): { milliInches: bigint; display: string } {
  if (unitMode === 'decimal_ft') {
    const milliFt = parseDecimalToMilli(ftVal, label);
    if (milliFt <= 0n) {
      throw new Error(`${label} must be greater than 0`);
    }
    const milliInches = milliFt * 12n;
    if (milliInches > MAX_DIMENSION_MILLI_IN) {
      throw new Error(`${label} cannot exceed 1,000,000 ft`);
    }
    const whole = milliFt / 1000n;
    const frac = String(milliFt % 1000n).padStart(3, '0').replace(/0+$/, '');
    return {
      milliInches,
      display: `${whole}${frac ? '.' + frac : ''} ft`
    };
  }

  if (unitMode === 'ft_in') {
    if (typeof ftVal === 'number' && (!Number.isFinite(ftVal) || !Number.isInteger(ftVal))) {
      throw new Error(`${label} (feet) must be a whole non-negative integer`);
    }
    const ftStr = typeof ftVal === 'number' ? String(ftVal) : ftVal.trim();
    if (!/^\d+$/.test(ftStr)) {
      throw new Error(`${label} (feet) must be a whole non-negative integer`);
    }
    const ft = BigInt(ftStr);
    const inchesMilli =
      inVal === undefined || inVal === ''
        ? 0n
        : parseDecimalToMilli(inVal, `${label} (inches)`);

    if (inchesMilli >= 12000n) {
      throw new Error(`${label} (inches) must be less than 12`);
    }
    const milliInches = ft * MILLI_INCHES_PER_FOOT + inchesMilli;
    if (milliInches <= 0n) {
      throw new Error(`${label} must be greater than 0`);
    }
    if (milliInches > MAX_DIMENSION_MILLI_IN) {
      throw new Error(`${label} cannot exceed 1,000,000 ft`);
    }
    const inWhole = inchesMilli / 1000n;
    const inFrac = String(inchesMilli % 1000n).padStart(3, '0').replace(/0+$/, '');
    return {
      milliInches,
      display: `${ft} ft ${inWhole}${inFrac ? '.' + inFrac : ''} in`
    };
  }

  throw new Error(`Unsupported measurement unit mode: ${String(unitMode)}`);
}

export function calculateMeasurements(sections: MeasurementInput[]): {
  sections: CalculatedMeasurement[];
  total_area_milli_sqft: number;
} {
  if (!Array.isArray(sections) || sections.length === 0) {
    throw new Error('At least one room/section measurement is required');
  }

  let totalArea = 0n;
  const calculated: CalculatedMeasurement[] = sections.map((sec, idx) => {
    const name = (sec.section_name || '').trim();
    if (!name) {
      throw new Error(`Section name is required for row ${idx + 1}`);
    }
    if (name.length > 100) {
      throw new Error(`Section name is too long for "${name}"`);
    }

    const len = toMilliInches(sec.unit_mode, sec.length_ft, sec.length_in, `${name} length`);
    const wid = toMilliInches(sec.unit_mode, sec.width_ft, sec.width_in, `${name} width`);

    const qtyMilli =
      sec.quantity === undefined || sec.quantity === ''
        ? 1000n
        : parseDecimalToMilli(sec.quantity, `${name} quantity`);
    if (qtyMilli <= 0n) {
      throw new Error(`${name} quantity must be greater than 0`);
    }
    if (qtyMilli > MAX_QUANTITY_MILLI) {
      throw new Error(`${name} quantity cannot exceed 1,000,000`);
    }

    const singleAreaMilliSqft = divRoundHalfUp(
      len.milliInches * wid.milliInches * 1000n,
      SQ_MILLI_INCHES_PER_SQFT
    );
    const areaMilliSqft = divRoundHalfUp(singleAreaMilliSqft * qtyMilli, 1000n);
    if (areaMilliSqft <= 0n) {
      throw new Error(`Calculated area must be greater than 0 for "${name}"`);
    }
    if (areaMilliSqft > MAX_SAFE_MILLI) {
      throw new Error(`Calculated area for "${name}" exceeds maximum supported limit`);
    }

    totalArea += areaMilliSqft;
    if (totalArea > MAX_SAFE_MILLI) {
      throw new Error('Total calculated area exceeds maximum supported limit');
    }
    return {
      section_name: name,
      unit_mode: sec.unit_mode,
      length_milli_in: Number(len.milliInches),
      width_milli_in: Number(wid.milliInches),
      length_display: len.display,
      width_display: wid.display,
      quantity_milli: Number(qtyMilli),
      area_milli_sqft: Number(areaMilliSqft),
      sort_order: idx
    };
  });

  return {
    sections: calculated,
    total_area_milli_sqft: Number(totalArea)
  };
}

export function calculateMaterialEstimates(
  totalAreaMilliSqft: number,
  materials: MaterialEstimateInput[]
): CalculatedMaterialEstimate[] {
  if (!Array.isArray(materials) || materials.length === 0) {
    return [];
  }
  if (!Number.isInteger(totalAreaMilliSqft) || totalAreaMilliSqft <= 0) {
    throw new Error('Total area must be positive to estimate materials');
  }
  const areaBig = BigInt(totalAreaMilliSqft);

  return materials.map((mat, idx) => {
    const name = (mat.material_name || '').trim();
    const unit = (mat.unit_code || '').trim().toUpperCase();
    if (!name) throw new Error(`Material name is required for material row ${idx + 1}`);
    if (!unit) throw new Error(`Unit code is required for material "${name}"`);

    const coverageMilli = parseDecimalToMilli(
      mat.coverage_sqft_per_unit,
      `Coverage rate for "${name}"`
    );
    if (coverageMilli <= 0n) {
      throw new Error(`Coverage rate must be greater than 0 for "${name}"`);
    }
    if (coverageMilli > MAX_SAFE_MILLI) {
      throw new Error(`Coverage rate for "${name}" exceeds maximum supported limit`);
    }

    // estimated_qty_milli = round_half_up(totalAreaMilliSqft * 1000 / coverageMilli)
    const estQtyMilli = divRoundHalfUp(areaBig * 1000n, coverageMilli);
    if (estQtyMilli > MAX_SAFE_MILLI) {
      throw new Error(`Estimated quantity for "${name}" exceeds maximum supported limit`);
    }
    return {
      material_name: name,
      unit_code: unit,
      coverage_milli_sqft_per_unit: Number(coverageMilli),
      estimated_qty_milli: Number(estQtyMilli > 0n ? estQtyMilli : 1n),
      notes: mat.notes ? mat.notes.trim() : null
    };
  });
}

export function formatMilliNumber(milli: number, maxDecimals = 3): string {
  const abs = Math.abs(Math.trunc(milli || 0));
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, '0').slice(0, maxDecimals).replace(/0+$/, '');
  return `${milli < 0 ? '-' : ''}${whole}${frac ? '.' + frac : ''}`;
}
