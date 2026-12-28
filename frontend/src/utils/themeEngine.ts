export type ThemeMode = 'light' | 'dark';
export type ThemeSource = 'logo' | 'preset' | 'manual';

export interface BrandPaletteInput {
  primary: string;
  secondary: string;
  accent: string;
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
    palette: { primary: '#2563eb', secondary: '#1e40af', accent: '#0ea5e9', sidebar: '#0f172a' }
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    description: 'Crisp marine blues with high-clarity contrast',
    palette: { primary: '#0284c7', secondary: '#0369a1', accent: '#14b8a6', sidebar: '#0c2438' }
  },
  {
    id: 'emerald',
    name: 'Emerald Green',
    description: 'Clean forest & emerald tones',
    palette: { primary: '#059669', secondary: '#047857', accent: '#0d9488', sidebar: '#0b2922' }
  },
  {
    id: 'purple',
    name: 'Royal Purple',
    description: 'Refined violet & plum studio palette',
    palette: { primary: '#7c3aed', secondary: '#5b21b6', accent: '#ec4899', sidebar: '#1e1633' }
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    description: 'Neutral monochrome graphite with subtle sky accent',
    palette: { primary: '#334155', secondary: '#1e293b', accent: '#0284c7', sidebar: '#111827' }
  },
  {
    id: 'burgundy',
    name: 'Burgundy',
    description: 'Executive wine & warm amber accents',
    palette: { primary: '#9f1239', secondary: '#881337', accent: '#d97706', sidebar: '#2a0f18' }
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
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')
  );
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

/**
 * Pure pixel-buffer color extractor (works in both Browser Canvas and Node tests).
 * Filters out transparent, near-white, near-black, and neutral background pixels,
 * prioritizing dominant saturated brand colors.
 */
export function extractPaletteFromRgba(rgba: Uint8ClampedArray | Uint8Array): BrandPaletteInput {
  interface Bucket {
    rSum: number;
    gSum: number;
    bSum: number;
    count: number;
    score: number;
  }
  const buckets = new Map<number, Bucket>();
  const fallbackBuckets = new Map<number, Bucket>();

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    if (a < 128) continue; // Ignore transparent pixels

    const hsl = rgbToHsl({ r, g, b });
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);

    // Track non-extreme pixels as grayscale fallback
    if (hsl.l > 0.12 && hsl.l < 0.88) {
      const fb = fallbackBuckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0, score: 0 };
      fb.rSum += r;
      fb.gSum += g;
      fb.bSum += b;
      fb.count += 1;
      fb.score += 1;
      fallbackBuckets.set(key, fb);
    }

    // Ignore near-white, near-black, and low-saturation neutral grays
    const isNearWhite = hsl.l > 0.9 || (r > 235 && g > 235 && b > 235);
    const isNearBlack = hsl.l < 0.1 || (r < 25 && g < 25 && b < 25);
    if (isNearWhite || isNearBlack || hsl.s < 0.18) {
      continue;
    }

    // Weight clusters by saturation & mid-range lightness so vibrant brand colors win
    const lightnessWeight = 1 - Math.abs(hsl.l - 0.48) * 0.8;
    const weight = (0.4 + hsl.s * 2.2) * Math.max(0.25, lightnessWeight);
    const cur = buckets.get(key) || { rSum: 0, gSum: 0, bSum: 0, count: 0, score: 0 };
    cur.rSum += r;
    cur.gSum += g;
    cur.bSum += b;
    cur.count += 1;
    cur.score += weight;
    buckets.set(key, cur);
  }

  const activeMap = buckets.size > 0 ? buckets : fallbackBuckets;
  if (activeMap.size === 0) {
    return { ...THEME_PRESETS[0].palette };
  }

  const ranked = Array.from(activeMap.values())
    .sort((a, b) => b.score - a.score)
    .map((b) => ({
      rgb: { r: b.rSum / b.count, g: b.gSum / b.count, b: b.bSum / b.count },
      score: b.score
    }));

  const primaryRgb = ranked[0].rgb;
  const primaryHsl = rgbToHsl(primaryRgb);
  // Normalize primary lightness so buttons/links stay rich and readable
  const primaryHex = hslToHex({
    h: primaryHsl.h,
    s: Math.max(primaryHsl.s, buckets.size > 0 ? 0.45 : 0.1),
    l: Math.min(0.52, Math.max(0.32, primaryHsl.l))
  });

  // Find a distinct secondary color (distance >= 55) or derive a harmonious darker tone
  const distinctSecondary = ranked.find((c) => colorDistance(c.rgb, primaryRgb) >= 55);
  const secondaryHex = distinctSecondary
    ? hslToHex({
        h: rgbToHsl(distinctSecondary.rgb).h,
        s: Math.max(0.35, rgbToHsl(distinctSecondary.rgb).s),
        l: Math.min(0.45, Math.max(0.25, rgbToHsl(distinctSecondary.rgb).l))
      })
    : hslToHex({ h: primaryHsl.h, s: Math.min(0.85, primaryHsl.s + 0.08), l: 0.28 });

  // Find a third distinct accent color or shift hue complementarily
  const distinctAccent = ranked.find(
    (c) =>
      colorDistance(c.rgb, primaryRgb) >= 75 &&
      (!distinctSecondary || colorDistance(c.rgb, distinctSecondary.rgb) >= 55)
  );
  const accentHex = distinctAccent
    ? hslToHex({
        h: rgbToHsl(distinctAccent.rgb).h,
        s: Math.max(0.5, rgbToHsl(distinctAccent.rgb).s),
        l: 0.48
      })
    : hslToHex({
        h: (primaryHsl.h + 35) % 360,
        s: Math.max(0.55, primaryHsl.s),
        l: 0.48
      });

  // Coordinated deep sidebar derived from primary hue
  const sidebarHex = hslToHex({
    h: primaryHsl.h,
    s: buckets.size > 0 ? 0.36 : 0.12,
    l: 0.14
  });

  return {
    primary: primaryHex,
    secondary: secondaryHex,
    accent: accentHex,
    sidebar: sidebarHex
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
        return extractPaletteFromRgba(data);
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
  return extractPaletteFromRgba(data);
}

export interface ThemeCssVariables {
  '--brand-primary': string;
  '--brand-primary-hover': string;
  '--brand-primary-fg': string;
  '--brand-primary-soft': string;
  '--brand-secondary': string;
  '--brand-accent': string;
  '--app-background': string;
  '--surface-background': string;
  '--surface-muted': string;
  '--text-primary': string;
  '--text-secondary': string;
  '--border-color': string;
  '--sidebar-background': string;
  '--sidebar-surface': string;
  '--sidebar-text': string;
  '--sidebar-muted': string;
  '--sidebar-active-bg': string;
  '--sidebar-active-text': string;
}

export function buildThemeTokens(
  palette: BrandPaletteInput,
  mode: ThemeMode
): ThemeCssVariables {
  const primary = normalizeHex(palette.primary, '#2563eb');
  const pHsl = rgbToHsl(hexToRgb(primary));

  // Ensure readable primary button color in both light and dark modes
  const adjustedPrimary =
    mode === 'dark'
      ? hslToHex({ h: pHsl.h, s: Math.max(pHsl.s, 0.5), l: Math.max(0.52, Math.min(0.64, pHsl.l + 0.1)) })
      : primary;
  const primaryHover = hslToHex({
    h: pHsl.h,
    s: pHsl.s,
    l: Math.max(0.22, rgbToHsl(hexToRgb(adjustedPrimary)).l - 0.08)
  });

  const secondary = normalizeHex(palette.secondary, '#1e40af');
  const accent = normalizeHex(palette.accent, '#0ea5e9');
  const defaultSidebar = hslToHex({ h: pHsl.h, s: Math.min(0.4, pHsl.s), l: 0.13 });
  const sidebarBg = normalizeHex(palette.sidebar || defaultSidebar, defaultSidebar);
  const sidebarFg = pickReadableForeground(sidebarBg);
  const sidebarIsDark = sidebarFg === '#ffffff';

  const appBg = palette.background
    ? normalizeHex(palette.background)
    : mode === 'dark'
      ? '#0b1120'
      : '#f4f6fa';

  const surfaceBg = palette.surface
    ? normalizeHex(palette.surface)
    : mode === 'dark'
      ? '#111827'
      : '#ffffff';

  const defaultText = mode === 'dark' ? '#f1f5f9' : '#0f172a';
  const candidateText = palette.text ? normalizeHex(palette.text, defaultText) : defaultText;
  const textPrimary = getContrastRatio(surfaceBg, candidateText) >= 4.5 ? candidateText : pickReadableForeground(surfaceBg);

  const pRgb = hexToRgb(adjustedPrimary);
  const softAlpha = mode === 'dark' ? 0.18 : 0.1;

  return {
    '--brand-primary': adjustedPrimary,
    '--brand-primary-hover': primaryHover,
    '--brand-primary-fg': pickReadableForeground(adjustedPrimary),
    '--brand-primary-soft': `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${softAlpha})`,
    '--brand-secondary': secondary,
    '--brand-accent': accent,
    '--app-background': appBg,
    '--surface-background': surfaceBg,
    '--surface-muted': mode === 'dark' ? '#1e293b' : '#f8fafc',
    '--text-primary': textPrimary,
    '--text-secondary': mode === 'dark' ? '#94a3b8' : '#475569',
    '--border-color': mode === 'dark' ? '#1f2937' : '#e2e8f0',
    '--sidebar-background': sidebarBg,
    '--sidebar-surface': sidebarIsDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)',
    '--sidebar-text': sidebarFg,
    '--sidebar-muted': sidebarIsDark ? '#94a3b8' : '#475569',
    '--sidebar-active-bg': adjustedPrimary,
    '--sidebar-active-text': pickReadableForeground(adjustedPrimary)
  };
}
