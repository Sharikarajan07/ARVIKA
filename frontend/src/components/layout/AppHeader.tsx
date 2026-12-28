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
  const currentLabel = NAV_ITEMS.find((n) => n.id === props.activeTab)?.label || 'Dashboard';

  return (
    <header
      className="no-print sticky top-0 z-20 border-b px-6 py-3 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--surface-background)',
        borderColor: 'var(--border-color)'
      }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="font-medium truncate">{props.businessName}</span>
          <ChevronRight size={12} strokeWidth={2} />
          <span>{currentLabel}</span>
        </div>
        <h1 className="text-base font-semibold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
          {currentLabel}
        </h1>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-secondary)'
          }}
        >
          <ShieldCheck size={14} strokeWidth={1.75} style={{ color: 'var(--brand-primary)' }} />
          <span>
            {props.gstEnabled && props.gstin ? `GSTIN: ${props.gstin}` : 'GST Disabled'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => toggleThemeMode(Boolean(props.user))}
          title={themeMode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          className="p-2 rounded-lg border transition-colors hover:opacity-80 cursor-pointer"
          style={{
            backgroundColor: 'var(--surface-muted)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-primary)'
          }}
        >
          {themeMode === 'light' ? <Moon size={16} strokeWidth={1.75} /> : <Sun size={16} strokeWidth={1.75} />}
        </button>

        {props.user && (
          <button
            type="button"
            onClick={props.onOpenSettings}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium hover:opacity-85 transition-opacity cursor-pointer"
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
