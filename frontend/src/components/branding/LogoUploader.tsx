import { useRef, useState, type ChangeEvent } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { ConfirmDialog } from '../ui/Modal';
import { Button, Card } from '../ui/Primitives';

export function LogoUploader(props: {
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const { branding, getLogoUrl, uploadBusinessLogo, removeBusinessLogo } = useTheme();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const logoUrl = getLogoUrl();

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    props.onError('');

    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (file.type && !allowed.includes(file.type.toLowerCase())) {
      props.onError('Please select a valid PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      props.onError('Logo file exceeds the 5 MB limit.');
      return;
    }

    setBusy(true);
    try {
      const res = await uploadBusinessLogo(file);
      props.onSuccess(
        `Logo uploaded (${res.branding.logo_width}×${res.branding.logo_height}px). Extracted Primary ${res.extracted.primary} & Secondary ${res.extracted.secondary} — review the preview below and click Apply & Save Logo Theme.`
      );
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    props.onError('');
    setBusy(true);
    try {
      await removeBusinessLogo();
      setConfirmRemoveOpen(false);
      props.onSuccess('Business logo removed.');
    } catch (err) {
      props.onError(err instanceof Error ? err.message : 'Failed to remove logo');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Business Logo</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              PNG, JPG, or WebP up to 5 MB. Stored locally; colors are analyzed in your browser to build your theme.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button type="button" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
              <Upload size={14} strokeWidth={1.75} />
              <span>{busy ? 'Processing...' : logoUrl ? 'Replace Logo' : 'Upload Logo'}</span>
            </Button>
            {logoUrl && (
              <Button type="button" variant="danger" size="sm" disabled={busy} onClick={() => setConfirmRemoveOpen(true)}>
                <Trash2 size={14} strokeWidth={1.75} />
                <span>Remove</span>
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border p-4 bg-white text-slate-900 flex flex-col items-center justify-center min-h-[124px] gap-2" style={{ borderColor: 'var(--border-color)' }}>
            {logoUrl ? (
              <img src={logoUrl} alt="Logo on light background" className="max-h-20 max-w-[220px] object-contain" />
            ) : (
              <div className="flex flex-col items-center text-slate-400 gap-1">
                <ImageIcon size={24} strokeWidth={1.5} />
                <span className="text-xs">No logo uploaded</span>
              </div>
            )}
            <span className="text-[11px] text-slate-500">Light Background / A4 Print Preview</span>
          </div>

          <div
            className="rounded-xl border p-4 flex flex-col items-center justify-center min-h-[124px] gap-2"
            style={{
              backgroundColor: 'var(--sidebar-background)',
              color: 'var(--sidebar-text)',
              borderColor: 'var(--border-color)'
            }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt="Logo on dark background" className="max-h-20 max-w-[220px] object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-1" style={{ color: 'var(--sidebar-muted)' }}>
                <ImageIcon size={24} strokeWidth={1.5} />
                <span className="text-xs">No logo uploaded</span>
              </div>
            )}
            <span className="text-[11px]" style={{ color: 'var(--sidebar-muted)' }}>
              Dark Background / Sidebar Preview
            </span>
          </div>
        </div>

        {branding?.has_logo && branding.logo_width && (
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Stored locally: {branding.logo_mime} · {branding.logo_width}×{branding.logo_height} px ·{' '}
            {Math.round((branding.logo_size_bytes || 0) / 1024)} KB
          </p>
        )}
      </Card>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title="Remove Business Logo"
        description="Remove your uploaded business logo? If your active theme uses Automatic Logo Theme, it will fall back to the preset theme."
        confirmLabel="Remove Logo"
        danger
        busy={busy}
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={confirmRemove}
      />
    </>
  );
}
