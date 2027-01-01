import { useEffect } from 'react';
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
  Users,
  X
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
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onLogout: () => void;
  onShutdown: () => void;
}) {
  const { sidebarCollapsed, toggleSidebarCollapsed, getLogoUrl } = useTheme();
  const logoUrl = getLogoUrl();
  const initial = (props.user?.username || 'A').slice(0, 1).toUpperCase();

  useEffect(() => {
    if (!props.mobileOpen || !props.onCloseMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') props.onCloseMobile?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props.mobileOpen, props.onCloseMobile]);

  const renderContent = (isDrawer: boolean) => {
    const collapsed = !isDrawer && sidebarCollapsed;
    return (
      <aside
        className={`h-full flex flex-col transition-all duration-200 border-r ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
        style={{
          backgroundColor: 'var(--sidebar-background)',
          color: 'var(--sidebar-text)',
          borderColor: 'var(--sidebar-border)'
        }}
      >
        {/* Brand Header */}
        <div
          className="px-3.5 py-3 flex items-center justify-between gap-2 border-b shrink-0"
          style={{ borderColor: 'var(--sidebar-border)' }}
        >
          {logoUrl ? (
            <div className="flex-1 flex flex-col items-start min-w-0">
              <div
                className={`${
                  collapsed ? 'w-11 h-9 px-1 py-0.5' : 'w-full h-16 px-2 py-1'
                } rounded-xl flex items-center justify-center overflow-hidden border`}
                style={{
                  backgroundColor: 'var(--sidebar-surface)',
                  borderColor: 'var(--sidebar-border)'
                }}
              >
                <img src={logoUrl} alt={props.businessName} className="w-full h-full object-contain" />
              </div>
              {!collapsed && (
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
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-sm font-bold tracking-tight truncate">ARVIKA</p>
                  <p className="text-[11px] truncate" style={{ color: 'var(--sidebar-muted)' }}>
                    {props.businessName}
                  </p>
                </div>
              )}
            </div>
          )}

          {isDrawer ? (
            <button
              type="button"
              onClick={props.onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
              style={{ color: 'var(--sidebar-muted)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--sidebar-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <X size={17} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggleSidebarCollapsed(Boolean(props.user))}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
              style={{ color: 'var(--sidebar-muted)' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--sidebar-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              {collapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Main navigation" className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto">
          {GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((n) => n.group === group);
            return (
              <div key={group} className="space-y-1">
                {!collapsed && (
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
                      onClick={() => {
                        props.onSelectTab(item.id);
                        if (isDrawer) props.onCloseMobile?.();
                      }}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                        collapsed ? 'justify-center px-2' : ''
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
                        if (!isActive) e.currentTarget.style.backgroundColor = 'var(--sidebar-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <Icon size={17} strokeWidth={isActive ? 2 : 1.75} className="shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Footer: User & System Controls */}
        <div
          className="p-3 border-t space-y-2.5 shrink-0"
          style={{ borderColor: 'var(--sidebar-border)' }}
        >
          {props.user && !collapsed && (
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
          <div className={`flex gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
            <button
              type="button"
              onClick={props.onLogout}
              title="Logout"
              aria-label="Logout"
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium hover:opacity-85 transition-opacity cursor-pointer"
              style={{ backgroundColor: 'var(--sidebar-surface)', color: 'var(--sidebar-text)' }}
            >
              <LogOut size={14} strokeWidth={1.75} />
              {!collapsed && <span>Logout</span>}
            </button>
            <button
              type="button"
              onClick={props.onShutdown}
              title="Exit ARVIKA"
              aria-label="Exit ARVIKA"
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium text-white hover:opacity-90 transition-opacity cursor-pointer"
              style={{ backgroundColor: 'var(--status-danger)' }}
            >
              <Power size={14} strokeWidth={1.75} />
              {!collapsed && <span>Exit</span>}
            </button>
          </div>
          {collapsed && (
            <p className="text-[10px] text-center" style={{ color: 'var(--sidebar-muted)' }}>
              v0.1.0
            </p>
          )}
        </div>
      </aside>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar (>= 1024px) */}
      <div className="no-print hidden lg:block sticky top-0 h-screen shrink-0">
        {renderContent(false)}
      </div>

      {/* Tablet / Small Screen Slide-over Drawer (< 1024px) */}
      {props.mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 lg:hidden flex"
          style={{ backgroundColor: 'var(--backdrop-bg)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onCloseMobile?.();
          }}
        >
          <div className="h-full shadow-2xl">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
}
