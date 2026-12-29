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

export function normalizeHex(hex: string, fallback = '#2563eb'): string {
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

export function pickReadableForeground(bgHex: string): string {
  const whiteContrast = getContrastRatio(bgHex, '#ffffff');
  const darkContrast = getContrastRatio(bgHex, '#0f172a');
  return whiteContrast >= darkContrast ? '#ffffff' : '#0f172a';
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
 * - Preserves pure/tinted dark, light, neutral, and saturated chromatic clusters.
 * - Filters tiny 1-pixel noise while preventing pure white/black backgrounds from
 *   overwhelming chromatic brand colors.
 * - Returns 4-6 structured color roles: primary, secondary, accent, dark, light, neutral.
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

  // Detect optional outer perimeter background color (e.g. solid white or black canvas padding)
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
    // Only treat uniform near-white/near-black/neutral border as disposable canvas padding
    if (consistentEdge >= 0.72 && (meanHsl.l > 0.88 || meanHsl.l < 0.12 || meanHsl.s < 0.12)) {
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

    // 5-bit quantization (32x32x32) preserves subtle navy vs black vs turquoise differences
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

  const minNoiseCount = opaqueCount > 500 ? Math.max(2, Math.floor(opaqueCount * 0.0015)) : 1;
  const rawClusters = Array.from(buckets.values())
    .filter((b) => b.count >= minNoiseCount)
    .sort((a, b) => b.count - a.count)
    .map((b) => {
      const rgb = { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count };
      return { rgb, hsl: rgbToHsl(rgb), count: b.count };
    });

  const sourceList = rawClusters.length > 0 ? rawClusters : Array.from(buckets.values()).map((b) => {
    const rgb = { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count };
    return { rgb, hsl: rgbToHsl(rgb), count: b.count };
  });

  // Merge neighboring clusters within Euclidean distance 34
  const merged: ColorCluster[] = [];
  for (const item of sourceList) {
    const target = merged.find((m) => colorDistance(m.rgb, item.rgb) < 34);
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

  // 1. Dark brand cluster (prefer deep navy/blue/tinted dark over flat pure #000000, excluding canvas padding if avoidable)
  const darkCandidates = merged
    .filter((c) => c.hsl.l <= 0.28)
    .sort((a, b) => {
      const aScore = a.count * (a.hsl.s > 0.15 ? 2.2 : 1) * (isPaddingBg(a) ? 0.25 : 1);
      const bScore = b.count * (b.hsl.s > 0.15 ? 2.2 : 1) * (isPaddingBg(b) ? 0.25 : 1);
      return bScore - aScore;
    });

  // 2. Light brand cluster (ivory / off-white / tint)
  const lightCandidates = merged
    .filter((c) => c.hsl.l >= 0.82)
    .sort((a, b) => {
      const aScore = a.count * (isPaddingBg(a) ? 0.35 : 1);
      const bScore = b.count * (isPaddingBg(b) ? 0.35 : 1);
      return bScore - aScore;
    });

  // 3. Chromatic brand clusters (vivid or meaningful colors: exclude pure whites/blacks/grays)
  const chromatic = merged
    .filter((c) => c.hsl.s >= 0.22 && c.hsl.l >= 0.16 && c.hsl.l <= 0.84 && !isPaddingBg(c))
    .sort((a, b) => {
      const aScore = a.count * (0.6 + a.hsl.s * 1.9) * (1 - Math.abs(a.hsl.l - 0.5) * 0.55);
      const bScore = b.count * (0.6 + b.hsl.s * 1.9) * (1 - Math.abs(b.hsl.l - 0.5) * 0.55);
      return bScore - aScore;
    });

  // Pick Primary
  const primaryCluster = chromatic[0] || merged.find((c) => !isPaddingBg(c)) || merged[0];
  const pHsl = primaryCluster.hsl;
  const isWarmGoldHue = pHsl.h >= 24 && pHsl.h <= 58;
  const primaryHex =
    chromatic.length > 0
      ? hslToHex({
          h: pHsl.h,
          s: isWarmGoldHue ? Math.max(0.72, Math.min(0.95, pHsl.s)) : Math.max(0.48, Math.min(0.92, pHsl.s)),
          l: isWarmGoldHue ? Math.max(0.46, Math.min(0.56, pHsl.l)) : Math.max(0.36, Math.min(0.56, pHsl.l))
        })
      : hslToHex({ h: pHsl.h, s: 0.15, l: 0.38 });

  // Pick Secondary: strongly prefer a distinct contrasting hue (e.g., turquoise/blue alongside gold)
  const secondaryCandidates = chromatic
    .filter((c) => c !== primaryCluster && (hueDistance(c.hsl.h, pHsl.h) >= 45 || colorDistance(c.rgb, primaryCluster.rgb) >= 95))
    .sort((a, b) => {
      const aHueBonus = hueDistance(a.hsl.h, pHsl.h) >= 75 ? 3.5 : 1.0;
      const bHueBonus = hueDistance(b.hsl.h, pHsl.h) >= 75 ? 3.5 : 1.0;
      const aScore = a.count * (0.5 + a.hsl.s * 2.0) * aHueBonus;
      const bScore = b.count * (0.5 + b.hsl.s * 2.0) * bHueBonus;
      return bScore - aScore;
    });

  const secondaryCluster =
    secondaryCandidates[0] ||
    merged.find(
      (c) =>
        !isPaddingBg(c) &&
        c.hsl.l > 0.22 &&
        c.hsl.l < 0.78 &&
        colorDistance(c.rgb, primaryCluster.rgb) >= 75
    );

  const secondaryHex = secondaryCluster
    ? hslToHex({
        h: secondaryCluster.hsl.h,
        s: Math.max(0.48, secondaryCluster.hsl.s),
        l: Math.max(0.36, Math.min(0.5, secondaryCluster.hsl.l))
      })
    : hslToHex({
        h: (pHsl.h + 150) % 360,
        s: 0.62,
        l: 0.4
      });

  // Pick Accent: third distinct chromatic cluster or harmonized complementary accent
  const accentCluster = chromatic.find(
    (c) =>
      colorDistance(c.rgb, primaryCluster.rgb) >= 70 &&
      (!secondaryCluster || colorDistance(c.rgb, secondaryCluster.rgb) >= 65)
  );
  const accentHex = accentCluster
    ? hslToHex({
        h: accentCluster.hsl.h,
        s: Math.max(0.48, accentCluster.hsl.s),
        l: Math.max(0.38, Math.min(0.56, accentCluster.hsl.l))
      })
    : secondaryCluster
      ? hslToHex({
          h: (secondaryCluster.hsl.h + 18) % 360,
          s: Math.max(0.5, secondaryCluster.hsl.s),
          l: 0.48
        })
      : hslToHex({
          h: (pHsl.h + 32) % 360,
          s: Math.max(0.55, pHsl.s),
          l: 0.48
        });

  // Pick Dark brand color (sidebar & dark surfaces):
  // Never synthesize a muddy brown from warm yellow/gold/orange hues (20..70 deg)!
  let darkHex = '#0f172a';
  if (darkCandidates.length > 0) {
    const dc = darkCandidates[0];
    // If logo contains cool deep navy/teal/charcoal, preserve its hue cleanly at deep sidebar lightness (0.09..0.15)
    const isWarmMuddy = dc.hsl.s > 0.2 && dc.hsl.h >= 20 && dc.hsl.h <= 70;
    darkHex = isWarmMuddy
      ? '#111827'
      : hslToHex({
          h: dc.hsl.s > 0.12 ? dc.hsl.h : 220,
          s: dc.hsl.s > 0.12 ? Math.min(0.48, dc.hsl.s) : 0.22,
          l: Math.max(0.08, Math.min(0.15, dc.hsl.l))
        });
  } else if (secondaryCluster && secondaryCluster.hsl.s > 0.2 && !(secondaryCluster.hsl.h >= 20 && secondaryCluster.hsl.h <= 70)) {
    darkHex = hslToHex({ h: secondaryCluster.hsl.h, s: 0.38, l: 0.12 });
  } else if (!(pHsl.h >= 20 && pHsl.h <= 70)) {
    darkHex = hslToHex({ h: pHsl.h, s: 0.36, l: 0.12 });
  }

  // Pick Light brand color (soft ivory/slate tint)
  const lightCluster = lightCandidates[0];
  const lightHex = lightCluster
    ? hslToHex({
        h: lightCluster.hsl.h,
        s: Math.min(0.25, lightCluster.hsl.s),
        l: Math.max(0.95, lightCluster.hsl.l)
      })
    : '#f7f8fa';

  // Pick Supporting Neutral
  const neutralCluster = merged.find(
    (c) => c.hsl.s < 0.22 && c.hsl.l >= 0.32 && c.hsl.l <= 0.65 && !isPaddingBg(c)
  );
  const neutralHex = neutralCluster
    ? neutralCluster.hex
    : hslToHex({ h: rgbToHsl(hexToRgb(darkHex)).h, s: 0.16, l: 0.45 });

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
  const maxDim = 96;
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
  '--brand-secondary': string;
  '--brand-secondary-fg': string;
  '--brand-secondary-soft': string;
  '--brand-accent': string;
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
  '--table-header-bg': string;
  '--table-row-hover': string;
  '--text-primary': string;
  '--text-secondary': string;
  '--border-color': string;
  '--sidebar-background': string;
  '--sidebar-surface': string;
  '--sidebar-text': string;
  '--sidebar-muted': string;
  '--sidebar-active-bg': string;
  '--sidebar-active-text': string;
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
  const primary = normalizeHex(palette.primary, '#d49b17');
  const pHsl = rgbToHsl(hexToRgb(primary));
  const isWarmGold = pHsl.h >= 24 && pHsl.h <= 58;

  // Lift shaded warm amber/gold into luminous metallic gold rather than muddy brown
  const adjustedPrimary =
    mode === 'dark'
      ? hslToHex({
          h: pHsl.h,
          s: Math.max(pHsl.s, isWarmGold ? 0.78 : 0.52),
          l: isWarmGold ? Math.max(0.52, Math.min(0.6, pHsl.l + 0.08)) : Math.max(0.5, Math.min(0.62, pHsl.l))
        })
      : hslToHex({
          h: pHsl.h,
          s: isWarmGold ? Math.max(pHsl.s, 0.72) : pHsl.s,
          l: isWarmGold ? Math.max(0.46, Math.min(0.55, pHsl.l)) : Math.max(0.34, Math.min(0.54, pHsl.l))
        });

  const primaryHover = hslToHex({
    h: pHsl.h,
    s: pHsl.s,
    l: Math.max(0.24, rgbToHsl(hexToRgb(adjustedPrimary)).l - 0.08)
  });

  const secondaryRaw = normalizeHex(palette.secondary, '#0284c7');
  const sHsl = rgbToHsl(hexToRgb(secondaryRaw));
  const secondary =
    mode === 'dark'
      ? hslToHex({ h: sHsl.h, s: Math.max(0.45, sHsl.s), l: Math.max(0.46, Math.min(0.6, sHsl.l + 0.08)) })
      : secondaryRaw;

  const accentRaw = normalizeHex(palette.accent, '#0ea5e9');
  const accent =
    mode === 'dark'
      ? hslToHex({ h: rgbToHsl(hexToRgb(accentRaw)).h, s: Math.max(0.5, rgbToHsl(hexToRgb(accentRaw)).s), l: 0.56 })
      : accentRaw;

  // Derive dark brand anchor (never brown from warm primary!)
  const rawDark = palette.dark || palette.sidebar;
  let darkAnchor = rawDark ? normalizeHex(rawDark, '#0f172a') : '#0f172a';
  const darkAnchorHsl = rgbToHsl(hexToRgb(darkAnchor));
  if (darkAnchorHsl.s > 0.22 && darkAnchorHsl.h >= 20 && darkAnchorHsl.h <= 70 && darkAnchorHsl.l < 0.28) {
    // Guard against legacy brown sidebar values stored from earlier builds
    darkAnchor = '#0f172a';
  }
  const darkBaseHsl = rgbToHsl(hexToRgb(darkAnchor));
  const darkHue = darkBaseHsl.s > 0.1 ? darkBaseHsl.h : 220;
  const darkSat = darkBaseHsl.s > 0.1 ? Math.min(0.42, darkBaseHsl.s) : 0.24;

  const lightAnchor = normalizeHex(palette.light || '#f6f7fa', '#f6f7fa');
  const neutralAnchor = normalizeHex(palette.neutral || '#64748b', '#64748b');

  // Synchronize sidebar with light/dark mode and extracted dark brand anchor
  const lightSidebar =
    palette.sidebar && !isWarmMuddyHex(palette.sidebar)
      ? normalizeHex(palette.sidebar, darkAnchor)
      : hslToHex({ h: darkHue, s: darkSat, l: 0.12 });
  const darkModeSidebar = hslToHex({ h: darkHue, s: darkSat, l: 0.07 });
  const sidebarBg = mode === 'dark' ? darkModeSidebar : lightSidebar;
  const sidebarFg = pickReadableForeground(sidebarBg);
  const sidebarIsDark = sidebarFg === '#ffffff';

  const appBg = palette.background
    ? normalizeHex(palette.background)
    : mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.32, darkSat), l: 0.1 })
      : lightAnchor;

  const surfaceBg = palette.surface
    ? normalizeHex(palette.surface)
    : mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.28, darkSat), l: 0.14 })
      : '#ffffff';

  const headerBg =
    mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.3, darkSat), l: 0.12 })
      : '#ffffff';

  const surfaceMuted =
    mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.26, darkSat), l: 0.18 })
      : '#f8fafc';

  const inputBg =
    mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.28, darkSat), l: 0.11 })
      : '#ffffff';

  const borderColor =
    mode === 'dark'
      ? hslToHex({ h: darkHue, s: Math.min(0.24, darkSat), l: 0.23 })
      : '#e2e8f0';

  const defaultText = mode === 'dark' ? '#f1f5f9' : hslToHex({ h: darkHue, s: 0.35, l: 0.12 });
  const candidateText = palette.text ? normalizeHex(palette.text, defaultText) : defaultText;
  const textPrimary =
    getContrastRatio(surfaceBg, candidateText) >= 4.5
      ? candidateText
      : pickReadableForeground(surfaceBg);

  const pRgb = hexToRgb(adjustedPrimary);
  const sRgb = hexToRgb(secondary);
  const softAlpha = mode === 'dark' ? 0.2 : 0.12;

  return {
    '--brand-primary': adjustedPrimary,
    '--brand-primary-hover': primaryHover,
    '--brand-primary-fg': pickReadableForeground(adjustedPrimary),
    '--brand-primary-soft': `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${softAlpha})`,
    '--brand-secondary': secondary,
    '--brand-secondary-fg': pickReadableForeground(secondary),
    '--brand-secondary-soft': `rgba(${sRgb.r}, ${sRgb.g}, ${sRgb.b}, ${softAlpha})`,
    '--brand-accent': accent,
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
    '--table-header-bg': surfaceMuted,
    '--table-row-hover': mode === 'dark' ? hslToHex({ h: darkHue, s: 0.24, l: 0.17 }) : '#f1f5f9',
    '--text-primary': textPrimary,
    '--text-secondary': mode === 'dark' ? '#94a3b8' : '#475569',
    '--border-color': borderColor,
    '--sidebar-background': sidebarBg,
    '--sidebar-surface': sidebarIsDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
    '--sidebar-text': sidebarFg,
    '--sidebar-muted': sidebarIsDark ? '#94a3b8' : '#475569',
    '--sidebar-active-bg': adjustedPrimary,
    '--sidebar-active-text': pickReadableForeground(adjustedPrimary),
    '--status-success': mode === 'dark' ? '#34d399' : '#047857',
    '--status-success-soft': mode === 'dark' ? 'rgba(52, 211, 153, 0.16)' : 'rgba(5, 150, 105, 0.12)',
    '--status-warning': mode === 'dark' ? '#fbbf24' : '#b45309',
    '--status-warning-soft': mode === 'dark' ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.12)',
    '--status-danger': mode === 'dark' ? '#fb7185' : '#be123c',
    '--status-danger-soft': mode === 'dark' ? 'rgba(251, 113, 133, 0.16)' : 'rgba(225, 29, 72, 0.12)',
    '--chart-primary': adjustedPrimary,
    '--chart-secondary': secondary,
    '--chart-accent': accent
  };
}

function isWarmMuddyHex(hex: string): boolean {
  const hsl = rgbToHsl(hexToRgb(normalizeHex(hex, '#0f172a')));
  return hsl.s > 0.22 && hsl.h >= 20 && hsl.h <= 70 && hsl.l < 0.28;
}
