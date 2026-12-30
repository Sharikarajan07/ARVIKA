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
  Ruler,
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
  | 'sqft'
  | 'quotations'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'settings';

export const NAV_ITEMS: Array<{ id: NavTab; label: string; group: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', group: 'Directory & Catalog', icon: Users },
  { id: 'suppliers', label: 'Suppliers', group: 'Directory & Catalog', icon: Truck },
  { id: 'items', label: 'Products & Services', group: 'Directory & Catalog', icon: Package },
  { id: 'sqft', label: 'Square Feet Calculator', group: 'Tools', icon: Ruler },
  { id: 'quotations', label: 'Quotations', group: 'Billing & Finance', icon: FileText },
  { id: 'invoices', label: 'Sales Invoices', group: 'Billing & Finance', icon: Receipt },
  { id: 'payments', label: 'Payments', group: 'Billing & Finance', icon: CreditCard },
  { id: 'reports', label: 'Reports', group: 'System', icon: BarChart3 },
  { id: 'settings', label: 'Settings', group: 'System', icon: Settings }
];

const GROUPS = ['Overview', 'Directory & Catalog', 'Tools', 'Billing & Finance', 'System'];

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
  const initial = (props.user?.username || 'A').slice(0, 1).toUpperCase();

  return (
    <aside
      className={`no-print sticky top-0 h-screen shrink-0 flex flex-col transition-all duration-200 border-r ${
        sidebarCollapsed ? 'w-[76px]' : 'w-64'
      }`}
      style={{
        backgroundColor: 'var(--sidebar-background)',
        color: 'var(--sidebar-text)',
        borderColor: 'rgba(255, 255, 255, 0.08)'
      }}
    >
      {/* Brand Header */}
      <div className="px-3.5 py-3 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
        {logoUrl ? (
          <div className="flex-1 flex flex-col items-start min-w-0">
            <div
              className={`${
                sidebarCollapsed ? 'w-11 h-9 px-1 py-0.5' : 'w-full h-16 px-2 py-1'
              } rounded-xl flex items-center justify-center overflow-hidden border border-white/10`}
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.03)' }}
            >
              <img src={logoUrl} alt={props.businessName} className="w-full h-full object-contain" />
            </div>
            {!sidebarCollapsed && (
              <p className="text-[11px] font-medium truncate mt-1.5 pl-0.5 w-full" style={{ color: 'var(--sidebar-muted)' }}>
                {props.businessName}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center font-bold text-base shadow-xs"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-primary-fg)' }}
            >
              A
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight truncate">ARVIKA</p>
                <p className="text-[11px] truncate" style={{ color: 'var(--sidebar-muted)' }}>
                  {props.businessName}
                </p>
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => toggleSidebarCollapsed(Boolean(props.user))}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          style={{ color: 'var(--sidebar-muted)' }}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((n) => n.group === group);
          return (
            <div key={group} className="space-y-1">
              {!sidebarCollapsed && (
                <p
                  className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--sidebar-muted)' }}
                >
                  {group}
                </p>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = props.activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => props.onSelectTab(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                      sidebarCollapsed ? 'justify-center px-2' : ''
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--sidebar-active-bg)',
                            color: 'var(--sidebar-active-text)',
                            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.22)'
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
                    <Icon size={17} strokeWidth={isActive ? 2 : 1.75} className="shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer: User & System Controls */}
      <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0">
        {props.user && !sidebarCollapsed && (
          <div className="px-2.5 py-2 rounded-xl flex items-center gap-2.5" style={{ backgroundColor: 'var(--sidebar-surface)' }}>
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: 'var(--brand-secondary)', color: 'var(--brand-secondary-fg)' }}
            >
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{props.user.username}</p>
              <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sidebar-muted)' }}>
                {props.user.role} · v0.1.0
              </p>
            </div>
          </div>
        )}
        <div className={`flex gap-1.5 ${sidebarCollapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={props.onLogout}
            title="Logout"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium hover:opacity-85 transition-opacity cursor-pointer"
            style={{ backgroundColor: 'var(--sidebar-surface)', color: 'var(--sidebar-text)' }}
          >
            <LogOut size={14} strokeWidth={1.75} />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
          <button
            type="button"
            onClick={props.onShutdown}
            title="Exit ARVIKA"
            className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium bg-rose-600/90 hover:bg-rose-600 text-white transition-colors cursor-pointer"
          >
            <Power size={14} strokeWidth={1.75} />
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
