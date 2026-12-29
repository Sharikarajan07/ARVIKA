import { useState } from 'react';
import { Check, Moon, Palette, RefreshCw, RotateCcw, Save, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { normalizeHex, THEME_PRESETS, type BrandPaletteInput, type ThemeMode, type ThemeSource } from '../../utils/themeEngine';
import { Button, Card } from '../ui/Primitives';

const COLOR_FIELDS: Array<{ key: keyof BrandPaletteInput; label: string }> = [
  { key: 'primary', label: 'Primary Brand' },
  { key: 'secondary', label: 'Secondary Brand' },
  { key: 'accent', label: 'Accent' },
  { key: 'dark', label: 'Dark / Sidebar' },
  { key: 'background', label: 'Page Background' },
  { key: 'surface', label: 'Card Surface' },
  { key: 'text', label: 'Text Color' }
];

const EXTRACTED_ROLES: Array<{ key: string; label: string }> = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
  { key: 'neutral', label: 'Neutral' }
];

export function ThemeCustomizer(props: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const {
    branding,
    previewOverride,
    activePalette,
    themeMode,
    setPreview,
    saveThemeChanges,
    regenerateThemeFromLogo
  } = useTheme();
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const currentSource: ThemeSource = previewOverride?.theme_source ?? branding?.theme_source ?? 'preset';
  const currentPreset: string = previewOverride?.preset_id ?? branding?.preset_id ?? 'arvika-heritage';
  const hasLogo = Boolean(branding?.has_logo);
  const hasLogoPalette = Boolean(branding?.generated_palette?.primary);

  function patchPreview(patch: Parameters<typeof setPreview>[0]) {
    setPreview({ ...(previewOverride || {}), ...patch });
  }

  function handleColorChange(key: keyof BrandPaletteInput, val: string) {
      const baseManual = (previewOverride?.manual_palette ||
      branding?.manual_palette || {
        primary: activePalette.primary,
        secondary: activePalette.secondary,
        accent: activePalette.accent,
        dark: activePalette.dark || activePalette.sidebar || '#101827'
      }) as Record<string, string>;

    const nextManual: Record<string, string> = { ...baseManual, [key]: val };
    if (key === 'dark') {
      nextManual.sidebar = val;
    }

    patchPreview({
      theme_source: 'manual',
      manual_palette: nextManual
    });
  }

  async function handleSave() {
    props.onError('');
    setSaving(true);
    try {
      await saveThemeChanges();
      props.onSuccess('Theme and appearance settings saved.');
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to save theme');
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateFromLogo() {
    props.onError('');
    setRegenerating(true);
    try {
      const res = await regenerateThemeFromLogo();
      props.onSuccess(
        `Regenerated theme from uploaded logo (Primary ${res.extracted.primary}, Secondary ${res.extracted.secondary}).`
      );
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to regenerate theme from logo');
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Appearance Mode */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Appearance Mode</h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Switch between Light and Dark mode. Sidebar, header, cards, forms, and charts adapt together.
            </p>
          </div>
          <div className="flex gap-2">
            {(['light', 'dark'] as ThemeMode[]).map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={themeMode === m ? 'primary' : 'secondary'}
                onClick={() => patchPreview({ theme_mode: m })}
              >
                {m === 'light' ? <Sun size={14} strokeWidth={1.75} /> : <Moon size={14} strokeWidth={1.75} />}
                <span className="capitalize">{m} Mode</span>
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* Theme Source & Presets */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Palette size={17} strokeWidth={1.75} style={{ color: 'var(--brand-primary)' }} />
              <span>Color Theme Source</span>
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Use colors extracted from your uploaded logo, pick a curated preset, or customize manually.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!hasLogoPalette}
              variant={currentSource === 'logo' ? 'primary' : 'secondary'}
              onClick={() => patchPreview({ theme_source: 'logo' })}
            >
              Auto Logo Theme
            </Button>
            {hasLogo && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={regenerating}
                onClick={handleRegenerateFromLogo}
              >
                <RefreshCw size={13} strokeWidth={1.75} />
                <span>{regenerating ? 'Extracting...' : 'Regenerate from Logo'}</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={currentSource === 'preset' ? 'primary' : 'secondary'}
              onClick={() => patchPreview({ theme_source: 'preset' })}
            >
              Preset Theme
            </Button>
            <Button
              type="button"
              size="sm"
              variant={currentSource === 'manual' ? 'primary' : 'secondary'}
              onClick={() =>
                patchPreview({
                  theme_source: 'manual',
                  manual_palette: (previewOverride?.manual_palette ||
                    branding?.manual_palette || {
                      primary: activePalette.primary,
                      secondary: activePalette.secondary,
                      accent: activePalette.accent,
                      dark: activePalette.dark || activePalette.sidebar || '#101827'
                    }) as Record<string, string>
                })
              }
            >
              Manual Custom
            </Button>
          </div>
        </div>

        {/* Extracted Logo Palette Summary */}
        {branding?.generated_palette && (
          <div
            className="rounded-lg border p-3 space-y-2.5"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--surface-muted)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">Extracted Logo Color Roles</p>
              {hasLogo && !branding.generated_palette.dark && (
                <button
                  type="button"
                  onClick={handleRegenerateFromLogo}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--brand-primary-text)' }}
                >
                  Upgrade palette from logo now →
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {EXTRACTED_ROLES.map(({ key, label }) => {
                const hex = branding.generated_palette?.[key];
                if (!hex) return null;
                return (
                  <div
                    key={key}
                    className="themed-surface border rounded-md px-2 py-1.5 flex items-center gap-2"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <span
                      className="w-4 h-4 rounded border border-black/15 shrink-0"
                      style={{ backgroundColor: hex }}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                        {label}
                      </p>
                      <p className="text-[11px] font-mono truncate">{hex}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Presets Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEME_PRESETS.map((preset) => {
            const selected = currentSource === 'preset' && currentPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchPreview({ theme_source: 'preset', preset_id: preset.id })}
                className="text-left rounded-lg border p-3 transition-all cursor-pointer"
                style={{
                  borderColor: selected ? 'var(--brand-primary)' : 'var(--border-color)',
                  backgroundColor: selected ? 'var(--brand-primary-soft)' : 'var(--surface-muted)'
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{preset.name}</span>
                  {selected && <Check size={14} strokeWidth={2.5} style={{ color: 'var(--brand-primary)' }} />}
                </div>
                <p className="text-[11px] mt-1 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                  {preset.description}
                </p>
                <div className="flex gap-1.5 mt-2">
                  {[preset.palette.primary, preset.palette.secondary, preset.palette.accent, preset.palette.dark].map(
                    (c, idx) => (
                      <span key={idx} className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: c }} />
                    )
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Manual Color Customizer */}
        <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border-color)' }}>
          <p className="text-xs font-semibold">Custom Color Overrides</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {COLOR_FIELDS.map(({ key, label }) => {
              const currentHex =
                previewOverride?.manual_palette?.[key] ||
                (currentSource === 'manual' ? branding?.manual_palette?.[key] : undefined) ||
                activePalette[key] ||
                    (key === 'dark'
                  ? activePalette.sidebar || '#101827'
                  : key === 'background'
                    ? themeMode === 'dark'
                      ? '#0b1220'
                      : '#f5f2ea'
                    : key === 'surface'
                      ? themeMode === 'dark'
                        ? '#172438'
                        : '#ffffff'
                      : key === 'text'
                        ? themeMode === 'dark'
                          ? '#f5f2ea'
                          : '#101827'
                        : '#d4a43a');
              const validHex = normalizeHex(currentHex);
              return (
                <div
                  key={key}
                  className="rounded-lg border p-2.5 flex items-center gap-2"
                  style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--surface-muted)' }}
                >
                  <input
                    type="color"
                    value={validHex}
                    onChange={(e) => handleColorChange(key, e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium truncate">{label}</p>
                    <input
                      type="text"
                      maxLength={7}
                      value={currentHex}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9a-fA-F]{6}$/.test(v)) handleColorChange(key, v);
                      }}
                      className="themed-input w-full mt-0.5 rounded px-1.5 py-0.5 text-[11px] font-mono"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save / Reset / Cancel */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-color)' }}>
          {hasLogoPalette && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => patchPreview({ theme_source: 'logo', manual_palette: null })}
            >
              <RotateCcw size={14} strokeWidth={1.75} />
              <span>Reset to Logo Theme</span>
            </Button>
          )}
          {previewOverride && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(null)}>
              Cancel Changes
            </Button>
          )}
          <Button type="button" size="sm" disabled={saving} onClick={handleSave}>
            <Save size={14} strokeWidth={1.75} />
            <span>{saving ? 'Saving...' : 'Save Theme Settings'}</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
