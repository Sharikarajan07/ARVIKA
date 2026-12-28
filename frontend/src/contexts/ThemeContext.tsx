import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type BrandingProfile } from '../api';
import {
  buildThemeTokens,
  extractColorsFromImageFile,
  THEME_PRESETS,
  type BrandPaletteInput,
  type ThemeCssVariables,
  type ThemeMode,
  type ThemeSource
} from '../utils/themeEngine';

interface ThemeState {
  branding: BrandingProfile | null;
  previewOverride: Partial<BrandingProfile> | null;
  logoVersion: number;
  activeTokens: ThemeCssVariables;
  activePalette: BrandPaletteInput;
  themeMode: ThemeMode;
  sidebarCollapsed: boolean;
  loading: boolean;
  refreshPublicBranding: () => Promise<void>;
  refreshAuthBranding: () => Promise<void>;
  setPreview: (patch: Partial<BrandingProfile> | null) => void;
  saveThemeChanges: (patch?: Partial<BrandingProfile>) => Promise<BrandingProfile>;
  toggleThemeMode: (authenticated: boolean) => Promise<void>;
  toggleSidebarCollapsed: (authenticated: boolean) => Promise<void>;
  uploadBusinessLogo: (file: File) => Promise<{ branding: BrandingProfile; extracted: BrandPaletteInput }>;
  removeBusinessLogo: () => Promise<BrandingProfile>;
  getLogoUrl: () => string | null;
}

const ThemeContext = createContext<ThemeState | null>(null);

function resolvePalette(b: Partial<BrandingProfile> | null): BrandPaletteInput {
  const source: ThemeSource = b?.theme_source || 'preset';
  if (source === 'manual' && b?.manual_palette?.primary) {
    return b.manual_palette as unknown as BrandPaletteInput;
  }
  if (source === 'logo' && b?.generated_palette?.primary) {
    return b.generated_palette as unknown as BrandPaletteInput;
  }
  const preset = THEME_PRESETS.find((p) => p.id === (b?.preset_id || 'classic')) || THEME_PRESETS[0];
  return preset.palette;
}

export function ThemeProvider(props: { children: ReactNode }) {
  const [branding, setBranding] = useState<BrandingProfile | null>(null);
  const [previewOverride, setPreviewOverride] = useState<Partial<BrandingProfile> | null>(null);
  const [logoVersion, setLogoVersion] = useState<number>(Date.now());
  const [loading, setLoading] = useState(true);

  const effective = useMemo<Partial<BrandingProfile> | null>(() => {
    if (!branding && !previewOverride) return null;
    return { ...(branding || {}), ...(previewOverride || {}) };
  }, [branding, previewOverride]);

  const themeMode: ThemeMode = effective?.theme_mode === 'dark' ? 'dark' : 'light';
  const sidebarCollapsed = Boolean(effective?.sidebar_collapsed);
  const activePalette = useMemo(() => resolvePalette(effective), [effective]);
  const activeTokens = useMemo(() => buildThemeTokens(activePalette, themeMode), [activePalette, themeMode]);

  useEffect(() => {
    const root = document.documentElement;
    for (const [key, val] of Object.entries(activeTokens)) {
      root.style.setProperty(key, val);
    }
    root.dataset.theme = themeMode;
  }, [activeTokens, themeMode]);

  const refreshPublicBranding = useCallback(async () => {
    try {
      const res = await api.getPublicBranding();
      setBranding(res.branding);
      setLogoVersion(Date.now());
    } catch {
      // Non-fatal on initial load if backend unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAuthBranding = useCallback(async () => {
    try {
      const res = await api.getBranding();
      setBranding(res.branding);
      setPreviewOverride(null);
      setLogoVersion(Date.now());
    } catch {
      // Fall back silently to current branding if endpoint unavailable
    }
  }, []);

  useEffect(() => {
    refreshPublicBranding();
  }, [refreshPublicBranding]);

  const saveThemeChanges = useCallback(
    async (patch?: Partial<BrandingProfile>) => {
      const merged = { ...(previewOverride || {}), ...(patch || {}) };
      const res = await api.updateBranding({
        theme_mode: merged.theme_mode ?? branding?.theme_mode,
        theme_source: merged.theme_source ?? branding?.theme_source,
        preset_id: merged.preset_id ?? branding?.preset_id,
        generated_palette: merged.generated_palette !== undefined ? merged.generated_palette : branding?.generated_palette,
        manual_palette: merged.manual_palette !== undefined ? merged.manual_palette : branding?.manual_palette,
        sidebar_collapsed: merged.sidebar_collapsed !== undefined ? merged.sidebar_collapsed : branding?.sidebar_collapsed
      });
      setBranding(res.branding);
      setPreviewOverride(null);
      return res.branding;
    },
    [branding, previewOverride]
  );

  const toggleThemeMode = useCallback(
    async (authenticated: boolean) => {
      const nextMode: ThemeMode = themeMode === 'light' ? 'dark' : 'light';
      setBranding((prev) => (prev ? { ...prev, theme_mode: nextMode } : prev));
      if (authenticated) {
        try {
          const res = await api.updateBranding({ theme_mode: nextMode });
          setBranding(res.branding);
        } catch {
          // Keep optimistic local toggle if request fails
        }
      }
    },
    [themeMode]
  );

  const toggleSidebarCollapsed = useCallback(
    async (authenticated: boolean) => {
      const nextVal = !sidebarCollapsed;
      setBranding((prev) => (prev ? { ...prev, sidebar_collapsed: nextVal } : prev));
      if (authenticated) {
        try {
          const res = await api.updateBranding({ sidebar_collapsed: nextVal });
          setBranding(res.branding);
        } catch {
          // Keep optimistic local toggle if request fails
        }
      }
    },
    [sidebarCollapsed]
  );

  const uploadBusinessLogo = useCallback(
    async (file: File) => {
      // Extract dominant colors locally in browser Canvas first
      const extracted = await extractColorsFromImageFile(file);
      await api.uploadLogo(file);
      const saved = await api.updateBranding({
        generated_palette: extracted as unknown as Record<string, string>,
        theme_source: 'logo'
      });
      setBranding(saved.branding);
      setPreviewOverride(null);
      setLogoVersion(Date.now());
      return { branding: saved.branding, extracted };
    },
    []
  );

  const removeBusinessLogo = useCallback(async () => {
    const res = await api.deleteLogo();
    setBranding(res.branding);
    setPreviewOverride(null);
    setLogoVersion(Date.now());
    return res.branding;
  }, []);

  const getLogoUrl = useCallback(() => {
    if (!effective?.has_logo) return null;
    return `/api/branding/logo?v=${logoVersion}`;
  }, [effective?.has_logo, logoVersion]);

  const value: ThemeState = {
    branding,
    previewOverride,
    logoVersion,
    activeTokens,
    activePalette,
    themeMode,
    sidebarCollapsed,
    loading,
    refreshPublicBranding,
    refreshAuthBranding,
    setPreview: setPreviewOverride,
    saveThemeChanges,
    toggleThemeMode,
    toggleSidebarCollapsed,
    uploadBusinessLogo,
    removeBusinessLogo,
    getLogoUrl
  };

  return <ThemeContext.Provider value={value}>{props.children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
