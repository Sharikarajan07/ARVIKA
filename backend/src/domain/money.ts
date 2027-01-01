/**
 * Authoritative fixed-precision money & GST calculation engine.
 *
 * Units:
 * - Money: integer paise (100 paise = ₹1.00)
 * - Quantity: integer milli-units (1000 = 1.000)
 * - GST Rate: integer basis points (1800 bps = 18.00%)
 *
 * Uses BigInt half-up rounding so JavaScript floating-point arithmetic is
 * never used as the authoritative source for financial totals.
 */

export interface LineItemInput {
  item_id?: string | null;
  item_name: string;
  hsn_sac?: string | null;
  unit_code?: string | null;
  quantity_milli: number;
  unit_price_paise: number;
  discount_paise?: number;
  gst_rate_bps?: number;
}

export interface CalculatedLineItem {
  item_id: string | null;
  item_name_snapshot: string;
  hsn_sac_snapshot: string | null;
  unit_code_snapshot: string | null;
  quantity_milli: number;
  unit_price_paise: number;
  discount_paise: number;
  allocated_document_discount_paise: number;
  gst_rate_bps: number;
  gross_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  line_total_paise: number;
}

export interface DocumentTotals {
  lines: CalculatedLineItem[];
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  gst_applied: boolean;
  is_interstate: boolean;
}

/**
 * Computes round_half_up(numerator / denominator) using BigInt.
 * Only non-negative values are expected for ARVIKA line/tax calculations.
 */
export function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error('Denominator must be positive');
  }
  if (numerator < 0n) {
    throw new Error('Negative numerator not supported');
  }
  return (numerator * 2n + denominator) / (denominator * 2n);
}

const MAX_SAFE_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

export function calculateDocumentTotals(options: {
  items: LineItemInput[];
  gstEnabled: boolean;
  businessGstin: string | null;
  businessStateCode: string | null;
  customerStateCode: string | null;
  documentDiscountPaise?: number;
}): DocumentTotals {
  const { items, gstEnabled, businessGstin, businessStateCode, customerStateCode } = options;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one line item is required');
  }

  const rawDocDiscount = options.documentDiscountPaise ?? 0;
  if (!Number.isInteger(rawDocDiscount) || rawDocDiscount < 0) {
    throw new Error('Document discount must be a non-negative integer');
  }
  const docDiscount = BigInt(rawDocDiscount);

  // GST is ONLY applied when explicitly enabled AND a non-blank GSTIN exists.
  const gstApplied = Boolean(gstEnabled && businessGstin && businessGstin.trim().length > 0);
  const bState = (businessStateCode || '').trim().toUpperCase();
  const cState = (customerStateCode || '').trim().toUpperCase();
  const isInterstate = gstApplied && bState.length > 0 && cState.length > 0 && bState !== cState;

  let subtotal = 0n;
  let totalLineDiscount = 0n;
  let totalPreDocTaxable = 0n;

  const prepared = items.map((item) => {
    if (!Number.isInteger(item.quantity_milli) || item.quantity_milli <= 0) {
      throw new Error(`Invalid quantity for "${item.item_name}"`);
    }
    if (!Number.isInteger(item.unit_price_paise) || item.unit_price_paise < 0) {
      throw new Error(`Invalid unit price for "${item.item_name}"`);
    }
    const discountPaise = item.discount_paise ?? 0;
    if (!Number.isInteger(discountPaise) || discountPaise < 0) {
      throw new Error(`Invalid discount for "${item.item_name}"`);
    }
    const rateBps = gstApplied ? (item.gst_rate_bps ?? 0) : 0;
    if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 2800) {
      throw new Error(`Invalid GST rate for "${item.item_name}"`);
    }

    const gross = divRoundHalfUp(BigInt(item.unit_price_paise) * BigInt(item.quantity_milli), 1000n);
    if (gross > MAX_SAFE_PAISE) {
      throw new Error(`Line amount exceeds maximum supported value for "${item.item_name}"`);
    }
    const disc = BigInt(discountPaise);
    if (disc > gross) {
      throw new Error(`Discount exceeds line amount for "${item.item_name}"`);
    }
    const preDocTaxable = gross - disc;

    subtotal += gross;
    totalLineDiscount += disc;
    totalPreDocTaxable += preDocTaxable;

    return {
      item,
      discountPaise,
      rateBps,
      gross,
      preDocTaxable
    };
  });

  if (subtotal > MAX_SAFE_PAISE) {
    throw new Error('Document subtotal exceeds maximum supported amount');
  }
  if (docDiscount > totalPreDocTaxable) {
    throw new Error('Document discount cannot exceed taxable subtotal');
  }

  // Proportionally allocate document-level discount BEFORE GST using deterministic BigInt largest-remainder distribution.
  const allocatedDocDiscounts: bigint[] = new Array(prepared.length).fill(0n);
  if (docDiscount > 0n && totalPreDocTaxable > 0n) {
    let allocatedSum = 0n;
    const remainders: Array<{ idx: number; rem: bigint }> = [];
    for (let i = 0; i < prepared.length; i++) {
      const weight = prepared[i].preDocTaxable;
      if (weight === 0n) {
        remainders.push({ idx: i, rem: 0n });
        continue;
      }
      const numerator = docDiscount * weight;
      const share = numerator / totalPreDocTaxable;
      const rem = numerator % totalPreDocTaxable;
      allocatedDocDiscounts[i] = share;
      allocatedSum += share;
      remainders.push({ idx: i, rem });
    }

    let leftover = docDiscount - allocatedSum;
    remainders.sort((a, b) => {
      if (b.rem > a.rem) return 1;
      if (b.rem < a.rem) return -1;
      return a.idx - b.idx;
    });
    for (const entry of remainders) {
      if (leftover <= 0n) break;
      if (allocatedDocDiscounts[entry.idx] < prepared[entry.idx].preDocTaxable) {
        allocatedDocDiscounts[entry.idx] += 1n;
        leftover -= 1n;
      }
    }
  }

  let totalTaxable = 0n;
  let totalCgst = 0n;
  let totalSgst = 0n;
  let totalIgst = 0n;
  let grandTotal = 0n;

  const lines: CalculatedLineItem[] = prepared.map((p, idx) => {
    const allocatedDoc = allocatedDocDiscounts[idx];
    const taxable = p.preDocTaxable - allocatedDoc;

    let cgst = 0n;
    let sgst = 0n;
    let igst = 0n;
    if (gstApplied && p.rateBps > 0 && taxable > 0n) {
      const taxTotal = divRoundHalfUp(taxable * BigInt(p.rateBps), 10000n);
      if (isInterstate) {
        igst = taxTotal;
      } else {
        // Intra-state split: CGST takes floor half, SGST takes remainder so CGST + SGST === taxTotal exactly.
        cgst = taxTotal / 2n;
        sgst = taxTotal - cgst;
      }
    }

    const lineTotal = taxable + cgst + sgst + igst;

    totalTaxable += taxable;
    totalCgst += cgst;
    totalSgst += sgst;
    totalIgst += igst;
    grandTotal += lineTotal;

    return {
      item_id: p.item.item_id ?? null,
      item_name_snapshot: p.item.item_name.trim(),
      hsn_sac_snapshot: p.item.hsn_sac ? p.item.hsn_sac.trim() : null,
      unit_code_snapshot: p.item.unit_code ? p.item.unit_code.trim() : null,
      quantity_milli: p.item.quantity_milli,
      unit_price_paise: p.item.unit_price_paise,
      discount_paise: p.discountPaise,
      allocated_document_discount_paise: Number(allocatedDoc),
      gst_rate_bps: p.rateBps,
      gross_paise: Number(p.gross),
      taxable_paise: Number(taxable),
      cgst_paise: Number(cgst),
      sgst_paise: Number(sgst),
      igst_paise: Number(igst),
      line_total_paise: Number(lineTotal)
    };
  });

  if (grandTotal > MAX_SAFE_PAISE) {
    throw new Error('Document total exceeds maximum supported amount');
  }

  return {
    lines,
    subtotal_paise: Number(subtotal),
    discount_paise: Number(totalLineDiscount + docDiscount),
    taxable_paise: Number(totalTaxable),
    cgst_paise: Number(totalCgst),
    sgst_paise: Number(totalSgst),
    igst_paise: Number(totalIgst),
    total_paise: Number(grandTotal),
    gst_applied: gstApplied,
    is_interstate: isInterstate
  };
}

/**
 * Formats integer paise to INR string using pure integer math (e.g. 12345 -> "123.45").
 */
export function formatPaiseToDecimal(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}${rupees}.${rem}`;
}

/**
 * Parses a decimal rupee string (e.g. "123.45" or "123") into exact integer paise.
 */
export function parseRupeesToPaise(input: string): number {
  const s = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) {
    throw new Error('Amount must be a non-negative number with at most 2 decimal places');
  }
  const [r, p = ''] = s.split('.');
  return Number(BigInt(r) * 100n + BigInt(p.padEnd(2, '0')));
}
