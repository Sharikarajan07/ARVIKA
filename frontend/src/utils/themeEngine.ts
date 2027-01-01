export type ThemeMode = 'light' | 'dark';
export type ThemeSource = 'logo' | 'preset' | 'manual';

export interface BrandPaletteInput {
  primary: string;
  secondary: string;
  accent: string;
  dark?: string;
  light?: string;
  neutral?: string;
  sidebar?: string;
  darkSurface?: string;
  darkBackground?: string;
  background?: string;
  surface?: string;
  text?: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  palette: BrandPaletteInput;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'arvika-heritage',
    name: 'ARVIKA Gold & Luxury Black',
    description: 'Signature ARVIKA Resin & Design metallic gold, ocean turquoise, deep luxury black & warm porcelain',
    palette: {
      primary: '#d6a747',
      secondary: '#087f8c',
      accent: '#f4e5bf',
      dark: '#0b0d12',
      darkSurface: '#17212b',
      darkBackground: '#0b0d12',
      light: '#f5f3ed',
      neutral: '#b8c2cc',
      sidebar: '#11151d'
    }
  },
  {
    id: 'classic',
    name: 'Classic Professional',
    description: 'Balanced slate & indigo for everyday business operations',
    palette: {
      primary: '#2563eb',
      secondary: '#0284c7',
      accent: '#0ea5e9',
      dark: '#0f172a',
      light: '#f8fafc',
      neutral: '#64748b',
      sidebar: '#0f172a'
    }
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    description: 'Crisp marine blues with teal accents',
    palette: {
      primary: '#0284c7',
      secondary: '#0d9488',
      accent: '#14b8a6',
      dark: '#0c2438',
      light: '#f4f9fc',
      neutral: '#64748b',
      sidebar: '#0c2438'
    }
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    description: 'Clean forest & emerald tones',
    palette: {
      primary: '#059669',
      secondary: '#0d9488',
      accent: '#10b981',
      dark: '#0b2922',
      light: '#f3faf7',
      neutral: '#64748b',
      sidebar: '#0b2922'
    }
  },
  {
    id: 'purple',
    name: 'Royal Purple',
    description: 'Refined violet & plum studio palette',
    palette: {
      primary: '#7c3aed',
      secondary: '#4f46e5',
      accent: '#ec4899',
      dark: '#1e1633',
      light: '#faf8ff',
      neutral: '#6b7280',
      sidebar: '#1e1633'
    }
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    description: 'Neutral monochrome graphite with subtle sky accent',
    palette: {
      primary: '#334155',
      secondary: '#475569',
      accent: '#0284c7',
      dark: '#111827',
      light: '#f8fafc',
      neutral: '#6b7280',
      sidebar: '#111827'
    }
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    description: 'Executive wine & warm amber accents',
    palette: {
      primary: '#9f1239',
      secondary: '#be185d',
      accent: '#d97706',
      dark: '#230d16',
      light: '#fdf8f9',
      neutral: '#71717a',
      sidebar: '#230d16'
    }
  }
];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export function normalizeHex(hex: string, fallback = '#d6a747'): string {
  const clean = (hex || '').trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(clean) ? clean : fallback;
}

export function hexToRgb(hex: string): Rgb {
  const h = normalizeHex(hex).slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
}

function relativeLuminance(rgb: Rgb): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hexToRgb(hex1));
  const l2 = relativeLuminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableForeground(bgHex: string, darkCandidate = '#0b0d12'): string {
  const darkHex = normalizeHex(darkCandidate, '#0b0d12');
  const whiteContrast = getContrastRatio(bgHex, '#ffffff');
  const darkContrast = getContrastRatio(bgHex, darkHex);
  return whiteContrast >= darkContrast ? '#ffffff' : darkHex;
}

function colorDistance(a: Rgb, b: Rgb): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

function hueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

interface ColorCluster {
  rgb: Rgb;
  hsl: Hsl;
  hex: string;
  count: number;
}

/**
 * Multi-color clustering extractor.
 * - Ignores transparent pixels (alpha < 128).
 * - Detects solid outer background padding (white/black/neutral) and suppresses it
 *   so large dark/light backgrounds never dominate chromatic brand pigments.
 * - Separates near-black/charcoal backgrounds from saturated turquoise/cyan accents.
 * - Returns up to 6 structured color roles: primary, secondary, accent, dark, light, neutral.
 */
export function extractPaletteFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  dimensions?: { width: number; height: number }
): BrandPaletteInput {
  interface Bucket {
    rSum: number;
    gSum: number;
    bSum: number;
    count: number;
  }

  const buckets = new Map<number, Bucket>();
  let opaqueCount = 0;

  const edgeColors: Rgb[] = [];
  if (dimensions && dimensions.width >= 4 && dimensions.height >= 4) {
    const { width, height } = dimensions;
    const samplePixel = (x: number, y: number) => {
      const idx = (y * width + x) * 4;
      if (idx + 3 < rgba.length && rgba[idx + 3] >= 128) {
        edgeColors.push({ r: rgba[idx], g: rgba[idx + 1], b: rgba[idx + 2] });
      }
    };
    for (let x = 0; x < width; x++) {
      samplePixel(x, 0);
      samplePixel(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      samplePixel(0, y);
      samplePixel(width - 1, y);
    }
  }

  let borderBg: Rgb | null = null;
  if (edgeColors.length > 0) {
    const avg = edgeColors.reduce(
      (acc, c) => ({ r: acc.r + c.r, g: acc.g + c.g, b: acc.b + c.b }),
      { r: 0, g: 0, b: 0 }
    );
    const mean = { r: avg.r / edgeColors.length, g: avg.g / edgeColors.length, b: avg.b / edgeColors.length };
    const consistentEdge = edgeColors.filter((c) => colorDistance(c, mean) < 22).length / edgeColors.length;
    const meanHsl = rgbToHsl(mean);
    if (consistentEdge >= 0.72 && (meanHsl.l > 0.86 || meanHsl.l < 0.16 || meanHsl.s < 0.14)) {
      borderBg = mean;
    }
  }

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    if (a < 128) continue;
    opaqueCount += 1;

    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const cur = buckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0 };
    cur.rSum += r;
    cur.gSum += g;
    cur.bSum += b;
    cur.count += 1;
    buckets.set(key, cur);
  }

  if (opaqueCount === 0 || buckets.size === 0) {
    return { ...THEME_PRESETS[0].palette };
  }

  const minNoiseCount = opaqueCount > 500 ? Math.max(2, Math.floor(opaqueCount * 0.0004)) : 1;
  const rawClusters = Array.from(buckets.values())
    .filter((b) => b.count >= minNoiseCount)
    .sort((a, b) => b.count - a.count)
    .map((b) => {
      const rgb = { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count };
      return { rgb, hsl: rgbToHsl(rgb), count: b.count };
    });

  const sourceList =
    rawClusters.length > 0
      ? rawClusters
      : Array.from(buckets.values()).map((b) => {
          const rgb = { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count };
          return { rgb, hsl: rgbToHsl(rgb), count: b.count };
        });

  // Merge neighboring shades strictly (26 Euclidean RGB distance) so black, slate, turquoise, and gold stay distinct
  const merged: ColorCluster[] = [];
  for (const item of sourceList) {
    const target = merged.find((m) => colorDistance(m.rgb, item.rgb) < 26);
    if (target) {
      const total = target.count + item.count;
      target.rgb = {
        r: (target.rgb.r * target.count + item.rgb.r * item.count) / total,
        g: (target.rgb.g * target.count + item.rgb.g * item.count) / total,
        b: (target.rgb.b * target.count + item.rgb.b * item.count) / total
      };
      target.hsl = rgbToHsl(target.rgb);
      target.hex = rgbToHex(target.rgb);
      target.count = total;
    } else {
      merged.push({
        rgb: item.rgb,
        hsl: item.hsl,
        hex: rgbToHex(item.rgb),
        count: item.count
      });
    }
  }

  const isPaddingBg = (c: ColorCluster) => borderBg !== null && colorDistance(c.rgb, borderBg) < 24;

  // 1. Dark foundation cluster (luxury black / deep charcoal / deep slate; avoids warm brown)
  const darkCandidates = merged
    .filter((c) => c.hsl.l <= 0.24 && (c.hsl.s < 0.45 || c.hsl.l <= 0.12))
    .sort((a, b) => {
      const aCoolBonus = a.hsl.h >= 195 && a.hsl.h <= 250 && a.hsl.s >= 0.08 ? 1.8 : 1;
      const bCoolBonus = b.hsl.h >= 195 && b.hsl.h <= 250 && b.hsl.s >= 0.08 ? 1.8 : 1;
      const aScore = a.count * aCoolBonus * (isPaddingBg(a) ? 0.35 : 1);
      const bScore = b.count * bCoolBonus * (isPaddingBg(b) ? 0.35 : 1);
      return bScore - aScore;
    });

  // 2. Light porcelain / champagne highlight cluster
  const lightCandidates = merged
    .filter((c) => c.hsl.l >= 0.84)
    .sort((a, b) => {
      const aWarmBonus = a.hsl.s >= 0.08 && a.hsl.s <= 0.65 ? 1.6 : 1;
      const bWarmBonus = b.hsl.s >= 0.08 && b.hsl.s <= 0.65 ? 1.6 : 1;
      const aScore = a.count * aWarmBonus * (isPaddingBg(a) ? 0.3 : 1);
      const bScore = b.count * bWarmBonus * (isPaddingBg(b) ? 0.3 : 1);
      return bScore - aScore;
    });

  // 3. Chromatic brand clusters: preserve vivid metallic gold and saturated turquoise/ocean resin (including deeper jewel tones) while keeping neutral darks/blacks in darkCandidates
  const chromatic = merged
    .filter(
      (c) =>
        !isPaddingBg(c) &&
        c.hsl.l <= 0.86 &&
        ((c.hsl.s >= 0.22 && c.hsl.l >= 0.19) ||
          (c.hsl.h >= 150 && c.hsl.h <= 212 && c.hsl.s >= 0.42 && c.hsl.l >= 0.08))
    )
    .sort((a, b) => {
      const aScore = a.count * (0.6 + a.hsl.s * 1.9) * (1 - Math.abs(a.hsl.l - 0.5) * 0.5);
      const bScore = b.count * (0.6 + b.hsl.s * 1.9) * (1 - Math.abs(b.hsl.l - 0.5) * 0.5);
      return bScore - aScore;
    });

  // Pick Primary (for metallic gold 34..54 deg, normalize cleanly into #D6A747 family rather than mustard/brown)
  const primaryCluster = chromatic[0] || merged.find((c) => !isPaddingBg(c) && c.hsl.l > 0.18) || merged[0];
  const pHsl = primaryCluster.hsl;
  const isWarmGoldHue = pHsl.h >= 34 && pHsl.h <= 54;
  const primaryHex =
    chromatic.length > 0
      ? hslToHex({
          h: pHsl.h,
          s: isWarmGoldHue ? Math.max(0.56, Math.min(0.76, pHsl.s)) : Math.max(0.48, Math.min(0.9, pHsl.s)),
          l: isWarmGoldHue
            ? Math.max(0.5, Math.min(0.58, pHsl.l))
            : pHsl.h >= 24 && pHsl.h < 34
              ? Math.max(0.44, Math.min(0.56, pHsl.l))
              : Math.max(0.36, Math.min(0.54, pHsl.l))
        })
      : hslToHex({ h: pHsl.h, s: 0.15, l: 0.38 });

  // Pick Secondary: STRICTLY prefer a genuinely distinct contrasting hue (>= 42 deg away, e.g. turquoise vs gold)
  // so darker shaded browns/bevels of the same gold hue never steal the secondary slot.
  const distinctHueCandidates = chromatic
    .filter((c) => c !== primaryCluster && hueDistance(c.hsl.h, pHsl.h) >= 42)
    .sort((a, b) => {
      const aHueBonus = hueDistance(a.hsl.h, pHsl.h) >= 75 ? 4.5 : 1.5;
      const bHueBonus = hueDistance(b.hsl.h, pHsl.h) >= 75 ? 4.5 : 1.5;
      const aScore = a.count * (0.4 + a.hsl.s * 2.2) * aHueBonus;
      const bScore = b.count * (0.4 + b.hsl.s * 2.2) * bHueBonus;
      return bScore - aScore;
    });

  const secondaryCluster =
    distinctHueCandidates[0] ||
    chromatic.find((c) => c !== primaryCluster && colorDistance(c.rgb, primaryCluster.rgb) >= 95) ||
    merged.find(
      (c) =>
        !isPaddingBg(c) &&
        c.hsl.l > 0.22 &&
        c.hsl.l < 0.78 &&
        colorDistance(c.rgb, primaryCluster.rgb) >= 85
    );

  const secondaryHex = secondaryCluster
    ? (() => {
        const sHsl = secondaryCluster.hsl;
        const isCoolOcean = sHsl.h >= 155 && sHsl.h <= 220;
        return hslToHex({
          h: sHsl.h,
          s: isCoolOcean ? Math.max(0.68, Math.min(0.9, sHsl.s)) : Math.max(0.5, Math.min(0.9, sHsl.s)),
          l: isCoolOcean ? Math.max(0.28, Math.min(0.42, sHsl.l + 0.1)) : Math.max(0.28, Math.min(0.48, sHsl.l))
        });
      })()
    : hslToHex({
        h: (pHsl.h + 148) % 360,
        s: 0.78,
        l: 0.32
      });

  // Pick Accent: distinct 3rd hue cluster (avoid picking a dull brown bevel shadow when warm gold + turquoise exist)
  const accentCluster = chromatic.find(
    (c) =>
      c !== primaryCluster &&
      c !== secondaryCluster &&
      hueDistance(c.hsl.h, pHsl.h) >= 35 &&
      (!secondaryCluster || hueDistance(c.hsl.h, secondaryCluster.hsl.h) >= 35)
  );
  const accentHex = accentCluster
    ? hslToHex({
        h: accentCluster.hsl.h,
        s: Math.max(0.5, accentCluster.hsl.s),
        l: Math.max(0.42, Math.min(0.76, accentCluster.hsl.l))
      })
    : isWarmGoldHue
      ? '#f4e5bf'
      : secondaryCluster
        ? hslToHex({ h: (secondaryCluster.hsl.h + 12) % 360, s: 0.68, l: 0.46 })
        : hslToHex({ h: (pHsl.h + 32) % 360, s: 0.6, l: 0.48 });

  // Pick Dark foundation (luxury black / charcoal, never brown)
  let darkHex = '#0b0d12';
  if (darkCandidates.length > 0) {
    const dc = darkCandidates[0];
    const isWarmMuddy = dc.hsl.s > 0.18 && dc.hsl.h >= 20 && dc.hsl.h <= 70;
    darkHex = isWarmMuddy
      ? '#0b0d12'
      : hslToHex({
          h: dc.hsl.s > 0.08 ? dc.hsl.h : 222,
          s: dc.hsl.s > 0.08 ? Math.min(0.32, dc.hsl.s) : 0.24,
          l: Math.max(0.055, Math.min(0.12, dc.hsl.l))
        });
  } else if (secondaryCluster && secondaryCluster.hsl.s > 0.2 && !(secondaryCluster.hsl.h >= 20 && secondaryCluster.hsl.h <= 70)) {
    darkHex = hslToHex({ h: Math.max(205, secondaryCluster.hsl.h), s: 0.28, l: 0.09 });
  } else if (!(pHsl.h >= 20 && pHsl.h <= 70)) {
    darkHex = hslToHex({ h: pHsl.h, s: 0.3, l: 0.1 });
  }

  // Pick Light surface tint (warm porcelain or clean neutral light)
  const lightCluster = lightCandidates[0];
  const lightHex = lightCluster
    ? hslToHex({
        h: lightCluster.hsl.h,
        s: lightCluster.hsl.s > 0.05 ? Math.min(0.28, lightCluster.hsl.s) : 0.18,
        l: Math.max(0.94, Math.min(0.96, lightCluster.hsl.l))
      })
    : '#f5f3ed';

  // Pick Supporting Neutral
  const neutralCluster = merged.find(
    (c) => c.hsl.s < 0.24 && c.hsl.l >= 0.48 && c.hsl.l <= 0.84 && !isPaddingBg(c)
  );
  const neutralHex = neutralCluster ? neutralCluster.hex : '#b8c2cc';

  return {
    primary: primaryHex,
    secondary: secondaryHex,
    accent: accentHex,
    dark: darkHex,
    light: lightHex,
    neutral: neutralHex,
    sidebar: darkHex
  };
}

export async function extractColorsFromImageFile(file: File): Promise<BrandPaletteInput> {
  const maxDim = 240;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width || 1, bitmap.height || 1));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(bitmap, 0, 0, width, height);
        const data = ctx.getImageData(0, 0, width, height).data;
        return extractPaletteFromRgba(data, { width, height });
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to FileReader data-URL decoding below
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode image file for color analysis'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  return extractPaletteFromRgba(data, { width, height });
}

export interface ThemeCssVariables {
  '--brand-primary': string;
  '--brand-primary-hover': string;
  '--brand-primary-fg': string;
  '--brand-primary-soft': string;
  '--brand-primary-text': string;
  '--brand-secondary': string;
  '--brand-secondary-fg': string;
  '--brand-secondary-soft': string;
  '--brand-secondary-text': string;
  '--brand-accent': string;
  '--brand-champagne': string;
  '--brand-dark': string;
  '--brand-light': string;
  '--brand-neutral': string;
  '--app-background': string;
  '--header-background': string;
  '--surface-background': string;
  '--surface-muted': string;
  '--modal-background': string;
  '--dropdown-background': string;
  '--input-background': string;
  '--input-border': string;
  '--btn-secondary-bg': string;
  '--btn-secondary-fg': string;
  '--btn-secondary-border': string;
  '--btn-secondary-hover': string;
  '--table-header-bg': string;
  '--table-row-hover': string;
  '--text-primary': string;
  '--text-secondary': string;
  '--text-muted': string;
  '--border-color': string;
  '--sidebar-background': string;
  '--sidebar-surface': string;
  '--sidebar-border': string;
  '--sidebar-hover': string;
  '--sidebar-text': string;
  '--sidebar-muted': string;
  '--sidebar-active-bg': string;
  '--sidebar-active-text': string;
  '--banner-pill-bg': string;
  '--banner-pill-text': string;
  '--banner-pill-border': string;
  '--focus-ring': string;
  '--backdrop-bg': string;
  '--status-success': string;
  '--status-success-soft': string;
  '--status-warning': string;
  '--status-warning-soft': string;
  '--status-danger': string;
  '--status-danger-soft': string;
  '--chart-primary': string;
  '--chart-secondary': string;
  '--chart-accent': string;
}

export function buildThemeTokens(
  palette: BrandPaletteInput,
  mode: ThemeMode
): ThemeCssVariables {
  const rawPrimary = normalizeHex(palette.primary, '#d6a747');
  const pHsl = rgbToHsl(hexToRgb(rawPrimary));
  const isWarmGold = pHsl.h >= 34 && pHsl.h <= 54;

  // Preserve refined gold (e.g. #d6a747) cleanly while ensuring dark/shaded amber uploads don't stay muddy brown
  const adjustedPrimary = isWarmGold
    ? pHsl.l >= 0.48 && pHsl.l <= 0.59 && pHsl.s >= 0.54
      ? rawPrimary
      : hslToHex({
          h: pHsl.h,
          s: Math.max(0.56, Math.min(0.78, pHsl.s)),
          l: mode === 'dark' ? Math.max(0.52, Math.min(0.58, pHsl.l + 0.05)) : Math.max(0.49, Math.min(0.56, pHsl.l))
        })
    : mode === 'dark'
      ? hslToHex({ h: pHsl.h, s: Math.max(0.5, pHsl.s), l: Math.max(0.5, Math.min(0.62, pHsl.l + 0.05)) })
      : rawPrimary;

  const primaryAdjHsl = rgbToHsl(hexToRgb(adjustedPrimary));
  const primaryHover = hslToHex({
    h: primaryAdjHsl.h,
    s: primaryAdjHsl.s,
    l: mode === 'dark' ? Math.min(0.66, primaryAdjHsl.l + 0.07) : Math.max(0.32, primaryAdjHsl.l - 0.07)
  });

  const secondary = normalizeHex(palette.secondary, '#087f8c');
  const sHsl = rgbToHsl(hexToRgb(secondary));
  const accent = normalizeHex(palette.accent, '#f4e5bf');
  const champagne = isWarmGold ? '#f4e5bf' : hslToHex({ h: primaryAdjHsl.h, s: 0.42, l: 0.88 });

  // Anchor dark foundation (Deep luxury black #0B0D12 fallback; guard against warm brown sidebars)
  const rawDark = palette.dark || palette.sidebar;
  let darkAnchor = rawDark ? normalizeHex(rawDark, '#0b0d12') : '#0b0d12';
  if (isWarmMuddyHex(darkAnchor)) {
    darkAnchor = '#0b0d12';
  }
  const darkBaseHsl = rgbToHsl(hexToRgb(darkAnchor));
  const darkHue = darkBaseHsl.s > 0.08 ? darkBaseHsl.h : 214;
  const darkSat = darkBaseHsl.s > 0.08 ? Math.min(0.36, darkBaseHsl.s) : 0.28;

  const lightAnchor = normalizeHex(palette.light || '#f5f3ed', '#f5f3ed');
  const lightAnchorHsl = rgbToHsl(hexToRgb(lightAnchor));
  const isWarmPorcelain = lightAnchorHsl.s >= 0.05 && lightAnchorHsl.h >= 25 && lightAnchorHsl.h <= 65;

  const neutralAnchor = normalizeHex(palette.neutral || '#b8c2cc', '#b8c2cc');

  // Deep charcoal sidebar across both modes (or custom non-brown user override)
  const defaultCharcoalSidebar =
    darkBaseHsl.l <= 0.07 ? hslToHex({ h: darkHue, s: darkSat, l: 0.09 }) : darkAnchor;
  const sidebarBg =
    palette.sidebar && !isWarmMuddyHex(palette.sidebar)
      ? normalizeHex(palette.sidebar, defaultCharcoalSidebar)
      : defaultCharcoalSidebar;
  const sidebarFg = pickReadableForeground(sidebarBg, darkAnchor);
  const sidebarIsDark = sidebarFg === '#ffffff';
  const sidebarMuted = sidebarIsDark ? '#b8c2cc' : '#475569';

  // Dark Mode layers: Deep black bg (#0B0D12) < Deep charcoal sidebar/header (#11151D) < Deep slate cards (#17212B)
  const derivedDarkBg = palette.darkBackground
    ? normalizeHex(palette.darkBackground, '#0b0d12')
    : darkBaseHsl.l <= 0.08
      ? darkAnchor
      : hslToHex({ h: darkHue, s: Math.min(0.32, darkSat), l: 0.065 });

  const derivedDarkSurface = palette.darkSurface
    ? normalizeHex(palette.darkSurface, '#17212b')
    : hslToHex({ h: darkHue, s: Math.min(0.34, Math.max(0.24, darkSat)), l: 0.132 });

  const appBg = palette.background
    ? normalizeHex(palette.background)
    : mode === 'dark'
      ? derivedDarkBg
      : lightAnchor;

  const surfaceBg = palette.surface
    ? normalizeHex(palette.surface)
    : mode === 'dark'
      ? derivedDarkSurface
      : '#ffffff';

  const headerBg = mode === 'dark' ? sidebarBg : '#ffffff';

  const darkSurfaceHsl = rgbToHsl(hexToRgb(surfaceBg));
  const surfaceMuted =
    mode === 'dark'
      ? hslToHex({ h: darkSurfaceHsl.h || darkHue, s: Math.min(0.32, darkSat), l: Math.min(0.21, darkSurfaceHsl.l + 0.04) })
      : isWarmPorcelain
        ? '#f7f4ec'
        : '#f8fafc';

  const tableRowHover =
    mode === 'dark'
      ? hslToHex({ h: darkSurfaceHsl.h || darkHue, s: Math.min(0.34, darkSat), l: Math.min(0.23, darkSurfaceHsl.l + 0.055) })
      : isWarmPorcelain
        ? '#f0ece0'
        : '#f1f5f9';

  const inputBg =
    mode === 'dark'
      ? hslToHex({ h: darkSurfaceHsl.h || darkHue, s: Math.min(0.32, darkSat), l: 0.1 })
      : '#ffffff';

  const borderColor =
    mode === 'dark'
      ? hslToHex({ h: darkSurfaceHsl.h || darkHue, s: 0.22, l: 0.24 })
      : isWarmPorcelain
        ? '#dcd6c8'
        : '#e2e8f0';

  const defaultText = mode === 'dark' ? '#f5f3ed' : '#0b0d12';
  const candidateText = palette.text ? normalizeHex(palette.text, defaultText) : defaultText;
  const textPrimary =
    getContrastRatio(surfaceBg, candidateText) >= 4.5
      ? candidateText
      : pickReadableForeground(surfaceBg, darkAnchor);

  const textSecondary = mode === 'dark' ? '#b8c2cc' : '#434c59';
  const textMuted = mode === 'dark' ? '#8f9cab' : '#64748b';

  const primaryText =
    getContrastRatio(surfaceBg, adjustedPrimary) >= 4.5
      ? adjustedPrimary
      : hslToHex({ h: primaryAdjHsl.h, s: Math.min(0.82, primaryAdjHsl.s), l: mode === 'dark' ? 0.64 : 0.31 });

  const secondaryText =
    getContrastRatio(surfaceBg, secondary) >= 4.5
      ? secondary
      : hslToHex({ h: sHsl.h, s: Math.max(0.68, sHsl.s), l: mode === 'dark' ? 0.56 : 0.29 });

  const pRgb = hexToRgb(adjustedPrimary);
  const sRgb = hexToRgb(secondary);
  const softAlpha = mode === 'dark' ? 0.16 : 0.13;

  // Secondary button tokens: elevated surfaceMuted + gold-tinted border in Dark; white + near-black text in Light
  const btnSecondaryBg = mode === 'dark' ? surfaceMuted : '#ffffff';
  const btnSecondaryFg = mode === 'dark' ? textPrimary : '#0b0d12';
  const btnSecondaryBorder =
    mode === 'dark' ? `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.42)` : borderColor;
  const btnSecondaryHover = tableRowHover;

  const chartAccent =
    getContrastRatio(surfaceBg, accent) >= 3.0
      ? accent
      : hslToHex({ h: sHsl.h, s: 0.72, l: mode === 'dark' ? 0.58 : 0.42 });

  return {
    '--brand-primary': adjustedPrimary,
    '--brand-primary-hover': primaryHover,
    '--brand-primary-fg': pickReadableForeground(adjustedPrimary, '#0b0d12'),
    '--brand-primary-soft': `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${softAlpha})`,
    '--brand-primary-text': primaryText,
    '--brand-secondary': secondary,
    '--brand-secondary-fg': pickReadableForeground(secondary, '#0b0d12'),
    '--brand-secondary-soft': `rgba(${sRgb.r}, ${sRgb.g}, ${sRgb.b}, ${softAlpha})`,
    '--brand-secondary-text': secondaryText,
    '--brand-accent': accent,
    '--brand-champagne': champagne,
    '--brand-dark': darkAnchor,
    '--brand-light': lightAnchor,
    '--brand-neutral': neutralAnchor,
    '--app-background': appBg,
    '--header-background': headerBg,
    '--surface-background': surfaceBg,
    '--surface-muted': surfaceMuted,
    '--modal-background': surfaceBg,
    '--dropdown-background': surfaceBg,
    '--input-background': inputBg,
    '--input-border': borderColor,
    '--btn-secondary-bg': btnSecondaryBg,
    '--btn-secondary-fg': btnSecondaryFg,
    '--btn-secondary-border': btnSecondaryBorder,
    '--btn-secondary-hover': btnSecondaryHover,
    '--table-header-bg': surfaceMuted,
    '--table-row-hover': tableRowHover,
    '--text-primary': textPrimary,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,
    '--border-color': borderColor,
    '--sidebar-background': sidebarBg,
    '--sidebar-surface': sidebarIsDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(11, 13, 18, 0.06)',
    '--sidebar-border': sidebarIsDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(11, 13, 18, 0.12)',
    '--sidebar-hover': sidebarIsDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(11, 13, 18, 0.08)',
    '--sidebar-text': sidebarFg,
    '--sidebar-muted': sidebarMuted,
    '--sidebar-active-bg': adjustedPrimary,
    '--sidebar-active-text': pickReadableForeground(adjustedPrimary, '#0b0d12'),
    '--banner-pill-bg': sidebarIsDark ? 'rgba(244, 229, 191, 0.14)' : 'rgba(11, 13, 18, 0.08)',
    '--banner-pill-text': sidebarIsDark ? champagne : sidebarFg,
    '--banner-pill-border': sidebarIsDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(11, 13, 18, 0.16)',
    '--focus-ring': `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.28)`,
    '--backdrop-bg': 'rgba(11, 13, 18, 0.58)',
    '--status-success': mode === 'dark' ? '#34d399' : '#047857',
    '--status-success-soft': mode === 'dark' ? 'rgba(52, 211, 153, 0.16)' : 'rgba(5, 150, 105, 0.12)',
    '--status-warning': mode === 'dark' ? '#fbbf24' : '#b45309',
    '--status-warning-soft': mode === 'dark' ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.12)',
    '--status-danger': mode === 'dark' ? '#fb7185' : '#be123c',
    '--status-danger-soft': mode === 'dark' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(225, 29, 72, 0.12)',
    '--chart-primary': adjustedPrimary,
    '--chart-secondary': secondary,
    '--chart-accent': chartAccent
  };
}

function isWarmMuddyHex(hex: string): boolean {
  const hsl = rgbToHsl(hexToRgb(normalizeHex(hex, '#0b0d12')));
  return hsl.s > 0.2 && hsl.h >= 20 && hsl.h <= 70 && hsl.l < 0.28;
}
