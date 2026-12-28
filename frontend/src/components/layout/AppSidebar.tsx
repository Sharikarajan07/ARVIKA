import {
  BarChart3,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  Receipt,
  Settings,
  Truck,
  Users
} from 'lucide-react';
import type { UserInfo } from '../../api';
import { useTheme } from '../../contexts/ThemeContext';

export type NavTab =
  | 'dashboard'
  | 'customers'
  | 'suppliers'
  | 'items'
  | 'quotations'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'settings';

export const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'items', label: 'Products & Services', icon: Package },
  { id: 'quotations', label: 'Quotations', icon: FileText },
  { id: 'invoices', label: 'Sales Invoices', icon: Receipt },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export function AppSidebar(props: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  businessName: string;
  user: UserInfo | null;
  onLogout: () => void;
  onShutdown: () => void;
}) {
  const { sidebarCollapsed, toggleSidebarCollapsed, getLogoUrl } = useTheme();
  const logoUrl = getLogoUrl();

  return (
    <aside
      className={`no-print shrink-0 flex flex-col transition-all duration-200 border-r ${
        sidebarCollapsed ? 'w-[72px]' : 'w-64'
      }`}
      style={{
        backgroundColor: 'var(--sidebar-background)',
        color: 'var(--sidebar-text)',
        borderColor: 'rgba(255, 255, 255, 0.08)'
      }}
    >
      {/* Brand Header */}
      <div className="px-3.5 py-4 flex items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          {logoUrl ? (
            <div className="w-9 h-9 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden">
              <img src={logoUrl} alt={props.businessName} className="max-w-full max-h-full object-contain" />
            </div>
          ) : (
            <div
              className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              A
            </div>
          )}
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight truncate">ARVIKA</p>
              <p className="text-[11px] truncate" style={{ color: 'var(--sidebar-muted)' }}>
                {props.businessName}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggleSidebarCollapsed(Boolean(props.user))}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-md hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          style={{ color: 'var(--sidebar-muted)' }}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = props.activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => props.onSelectTab(item.id)}
              title={sidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-2' : ''
              }`}
              style={
                isActive
                  ? {
                      backgroundColor: 'var(--sidebar-active-bg)',
                      color: 'var(--sidebar-active-text)'
                    }
                  : {
                      color: 'var(--sidebar-text)',
                      backgroundColor: 'transparent'
                    }
              }
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = 'var(--sidebar-surface)';
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <Icon size={18} strokeWidth={1.75} className="shrink-0" />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Footer: User & System Controls */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {props.user && !sidebarCollapsed && (
          <div className="px-2 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--sidebar-surface)' }}>
            <p className="text-xs font-semibold truncate">{props.user.username}</p>
            <p className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--sidebar-muted)' }}>
              {props.user.role} · v0.1.0
            </p>
          </div>
        )}
        <div className={`flex gap-1.5 ${sidebarCollapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={props.onLogout}
            title="Logout"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer"
            style={{ backgroundColor: 'var(--sidebar-surface)', color: 'var(--sidebar-text)' }}
          >
            <LogOut size={15} strokeWidth={1.75} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
          <button
            type="button"
            onClick={props.onShutdown}
            title="Exit ARVIKA"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium bg-rose-600/90 hover:bg-rose-600 text-white transition-colors cursor-pointer"
          >
            <Power size={15} strokeWidth={1.75} />
            {!sidebarCollapsed && <span>Exit</span>}
          </button>
        </div>
        {sidebarCollapsed && (
          <p className="text-[10px] text-center" style={{ color: 'var(--sidebar-muted)' }}>
            v0.1.0
          </p>
        )}
      </div>
    </aside>
  );
}
