import { ChevronRight, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react';
import type { UserInfo } from '../../api';
import { useTheme } from '../../contexts/ThemeContext';
import { NAV_ITEMS, type NavTab } from './AppSidebar';

export function AppHeader(props: {
  activeTab: NavTab;
  businessName: string;
  gstEnabled: boolean;
  gstin: string | null;
  user: UserInfo | null;
  onOpenSettings: () => void;
}) {
  const { themeMode, toggleThemeMode } = useTheme();
  const current = NAV_ITEMS.find((n) => n.id === props.activeTab);

  return (
    <header
      className="no-print sticky top-0 z-20 h-16 border-b px-6 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--header-background)',
        borderColor: 'var(--border-color)'
      }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="font-medium truncate">{props.businessName}</span>
          <ChevronRight size={12} strokeWidth={2} />
          <span>{current?.group || 'Workspace'}</span>
          <ChevronRight size={12} strokeWidth={2} />
          <span style={{ color: 'var(--text-primary)' }}>{current?.label || 'Dashboard'}</span>
        </div>
        <h1 className="text-base font-bold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
          {current?.label || 'Dashboard'}
        </h1>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border"
          style={
            props.gstEnabled && props.gstin
              ? {
                  backgroundColor: 'var(--brand-secondary-soft)',
                  borderColor: 'transparent',
                  color: 'var(--brand-secondary-text)'
                }
              : {
                  backgroundColor: 'var(--surface-muted)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)'
                }
          }
        >
          <ShieldCheck size={14} strokeWidth={1.75} />
          <span>{props.gstEnabled && props.gstin ? `GSTIN: ${props.gstin}` : 'GST Disabled'}</span>
        </div>

        <button
          type="button"
          onClick={() => toggleThemeMode(Boolean(props.user))}
          title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-opacity hover:opacity-85 cursor-pointer"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)'
          }}
        >
          {themeMode === 'light' ? <Moon size={14} strokeWidth={1.75} /> : <Sun size={14} strokeWidth={1.75} />}
          <span className="hidden md:inline">{themeMode === 'light' ? 'Dark' : 'Light'}</span>
        </button>

        {props.user && (
          <button
            type="button"
            onClick={props.onOpenSettings}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium hover:opacity-85 transition-opacity cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)'
            }}
          >
            <UserIcon size={14} strokeWidth={1.75} style={{ color: 'var(--brand-primary)' }} />
            <span className="hidden md:inline">{props.user.username}</span>
          </button>
        )}
      </div>
    </header>
  );
}
