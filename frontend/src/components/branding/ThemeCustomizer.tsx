import { useEffect, useState } from 'react';
import { Check, Moon, Palette, RefreshCw, RotateCcw, Save, Sparkles, Sun, X } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import {
  hexToRgb,
  normalizeHex,
  rgbToHsl,
  THEME_PRESETS,
  type BrandPaletteInput,
  type ThemeMode,
  type ThemeSource
} from '../../utils/themeEngine';
import { Badge, Button, Card } from '../ui/Primitives';

const COLOR_FIELDS: Array<{ key: keyof BrandPaletteInput; label: string }> = [
  { key: 'primary', label: 'Primary Gold / Brand' },
  { key: 'secondary', label: 'Secondary Turquoise' },
  { key: 'accent', label: 'Accent Highlight' },
  { key: 'dark', label: 'Dark / Sidebar' },
  { key: 'light', label: 'Light Background Tint' },
  { key: 'neutral', label: 'Muted / Neutral' },
  { key: 'background', label: 'Page Background' },
  { key: 'surface', label: 'Card Surface' },
  { key: 'text', label: 'Text Color' }
];

const EXTRACTED_ROLES: Array<{ key: keyof BrandPaletteInput; label: string }> = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
  { key: 'neutral', label: 'Neutral' }
];

function HexColorControl(props: {
  label: string;
  currentHex: string;
  onCommit: (hex: string) => void;
}) {
  const { label, currentHex, onCommit } = props;
  const validHex = normalizeHex(currentHex);
  const [draft, setDraft] = useState(currentHex);

  useEffect(() => {
    setDraft(currentHex);
  }, [currentHex]);

  return (
    <div
      className="rounded-lg border p-2.5 flex items-center gap-2"
      style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--surface-muted)' }}
    >
      <input
        type="color"
        aria-label={`${label} color picker`}
        value={validHex}
        onChange={(e) => {
          setDraft(e.target.value);
          onCommit(e.target.value);
        }}
        className="w-8 h-8 rounded cursor-pointer border bg-transparent p-0 shrink-0"
        style={{ borderColor: 'var(--border-color)' }}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium truncate">{label}</p>
        <input
          type="text"
          aria-label={`${label} hex value`}
          maxLength={7}
          value={draft}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const normalized = raw.startsWith('#') ? raw : `#${raw}`;
            if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
              onCommit(normalized.toLowerCase());
            }
          }}
          onBlur={() => {
            const normalized = draft.startsWith('#') ? draft : `#${draft}`;
            if (/^#[0-9a-fA-F]{6}$/.test(normalized)) {
              const clean = normalized.toLowerCase();
              setDraft(clean);
              onCommit(clean);
            } else {
              setDraft(currentHex);
            }
          }}
          className="themed-input w-full mt-0.5 rounded px-1.5 py-0.5 text-[11px] font-mono"
        />
      </div>
    </div>
  );
}

export function ThemeCustomizer(props: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const {
    branding,
    previewOverride,
    pendingExtracted,
    activePalette,
    themeMode,
    setPreview,
    dismissPendingExtracted,
    applyExtractedPalette,
    saveThemeChanges,
    regenerateThemeFromLogo
  } = useTheme();
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const currentSource: ThemeSource = previewOverride?.theme_source ?? branding?.theme_source ?? 'preset';
  const currentPreset: string = previewOverride?.preset_id ?? branding?.preset_id ?? 'arvika-heritage';
  const hasLogo = Boolean(branding?.has_logo);
  const displayedExtracted = pendingExtracted || (branding?.generated_palette as BrandPaletteInput | null);
  const hasLogoPalette = Boolean(displayedExtracted?.primary);

  function patchPreview(patch: Parameters<typeof setPreview>[0]) {
    setPreview({ ...(previewOverride || {}), ...patch });
  }

  function handleColorChange(key: keyof BrandPaletteInput, val: string) {
    const baseManual = (previewOverride?.manual_palette ||
      branding?.manual_palette || {
        primary: activePalette.primary,
        secondary: activePalette.secondary,
        accent: activePalette.accent,
        dark: activePalette.dark || activePalette.sidebar || '#0b0d12',
        light: activePalette.light || '#f5f3ed',
        neutral: activePalette.neutral || '#b8c2cc'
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
        `Extracted Primary ${res.extracted.primary} and Secondary ${res.extracted.secondary} from your logo. Review the palette preview below before applying.`
      );
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to regenerate theme from logo');
    } finally {
      setRegenerating(false);
    }
  }

  async function handleApplyExtracted() {
    props.onError('');
    setSaving(true);
    try {
      await applyExtractedPalette();
      props.onSuccess('Extracted logo theme applied and saved across the workspace.');
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to apply extracted palette');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Pending Extracted Palette Review Card (shown before permanently applying) */}
      {pendingExtracted && (
        <Card
          className="space-y-3"
          padding="p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} style={{ color: 'var(--brand-primary-text)' }} />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">Extracted Logo Palette Preview</h3>
                  <Badge tone="secondary">Review Before Saving</Badge>
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  You are previewing colors extracted locally from your uploaded logo. Click Apply to persist or Discard to restore your previous theme.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={dismissPendingExtracted}>
                <X size={14} />
                <span>Discard Preview</span>
              </Button>
              <Button type="button" size="sm" disabled={saving} onClick={handleApplyExtracted}>
                <Check size={14} />
                <span>{saving ? 'Applying...' : 'Apply & Save Logo Theme'}</span>
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {EXTRACTED_ROLES.map(({ key, label }) => {
              const hex = pendingExtracted[key];
              if (!hex) return null;
              return (
                <div
                  key={key}
                  className="themed-muted border rounded-lg px-2.5 py-2 flex items-center gap-2"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <span
                    className="w-5 h-5 rounded-md border shrink-0"
                    style={{ backgroundColor: hex, borderColor: 'var(--border-color)' }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                      {label}
                    </p>
                    <p className="text-[11px] font-mono font-semibold truncate">{hex}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Appearance Mode */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Appearance Mode</h3>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Switch between Light and Dark mode. Sidebar, header, cards, forms, and charts update together immediately.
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
              <Palette size={17} strokeWidth={1.75} style={{ color: 'var(--brand-primary-text)' }} />
              <span>Color Theme Source</span>
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Use colors extracted from your uploaded logo, pick a curated preset, or customize every color manually.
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
                      dark: activePalette.dark || activePalette.sidebar || '#0b0d12',
                      light: activePalette.light || '#f5f3ed',
                      neutral: activePalette.neutral || '#b8c2cc'
                    }) as Record<string, string>
                })
              }
            >
              Manual Custom
            </Button>
          </div>
        </div>

        {/* Saved Extracted Logo Palette Summary */}
        {displayedExtracted && !pendingExtracted && (
          <div
            className="rounded-lg border p-3 space-y-2.5"
            style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--surface-muted)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">Saved Extracted Logo Color Roles</p>
              {hasLogo && (() => {
                if (!displayedExtracted.dark) return true;
                const pH = rgbToHsl(hexToRgb(displayedExtracted.primary)).h;
                const sH = rgbToHsl(hexToRgb(displayedExtracted.secondary)).h;
                const diff = Math.abs(pH - sH) % 360;
                return (diff > 180 ? 360 - diff : diff) < 42;
              })() && (
                <button
                  type="button"
                  onClick={handleRegenerateFromLogo}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--brand-secondary-text)' }}
                >
                  Re-extract distinct turquoise palette from logo →
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {EXTRACTED_ROLES.map(({ key, label }) => {
                const hex = displayedExtracted[key];
                if (!hex) return null;
                return (
                  <div
                    key={key}
                    className="themed-surface border rounded-md px-2 py-1.5 flex items-center gap-2"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <span
                      className="w-4 h-4 rounded border shrink-0"
                      style={{ backgroundColor: hex, borderColor: 'var(--border-color)' }}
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
                  {selected && <Check size={14} strokeWidth={2.5} style={{ color: 'var(--brand-primary-text)' }} />}
                </div>
                <p className="text-[11px] mt-1 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                  {preset.description}
                </p>
                <div className="flex gap-1.5 mt-2">
                  {[preset.palette.primary, preset.palette.secondary, preset.palette.accent, preset.palette.dark].map(
                    (c, idx) => (
                      <span
                        key={idx}
                        className="w-4 h-4 rounded-full border"
                        style={{ backgroundColor: c, borderColor: 'var(--border-color)' }}
                      />
                    )
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Manual Color Customizer (Override Every Role) */}
        <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border-color)' }}>
          <p className="text-xs font-semibold">Custom Color Overrides (Every Generated Role)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {COLOR_FIELDS.map(({ key, label }) => {
              const currentHex =
                previewOverride?.manual_palette?.[key] ||
                (currentSource === 'manual' ? branding?.manual_palette?.[key] : undefined) ||
                activePalette[key] ||
                (key === 'dark'
                  ? activePalette.sidebar || '#0b0d12'
                  : key === 'light'
                    ? '#f5f3ed'
                    : key === 'neutral'
                      ? '#b8c2cc'
                      : key === 'background'
                        ? themeMode === 'dark'
                          ? '#0b0d12'
                          : '#f5f3ed'
                        : key === 'surface'
                          ? themeMode === 'dark'
                            ? '#17212b'
                            : '#ffffff'
                          : key === 'text'
                            ? themeMode === 'dark'
                              ? '#f5f3ed'
                              : '#0b0d12'
                            : '#d6a747');
              return (
                <HexColorControl
                  key={key}
                  label={label}
                  currentHex={currentHex}
                  onCommit={(hex) => handleColorChange(key, hex)}
                />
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
            <Button type="button" variant="ghost" size="sm" onClick={dismissPendingExtracted}>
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
