'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  BarChart3,
  Users,
  Building2,
  UserCheck,
  ShieldCheck,
  Layers,
  CreditCard,
  IndianRupee,
  TicketPercent,
  LifeBuoy,
  Bell,
  Megaphone,
  ToggleRight,
  Activity,
  FileWarning,
  Database,
  ScrollText,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  Shield,
  Search,
  AlertOctagon,
  UserX,
  RotateCcw,
} from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';

interface NavGroup {
  label: string;
  items: { label: string; href: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { label: 'Dashboard', href: '/', icon: LayoutDashboard },
      { label: 'Global Search', href: '/global-search', icon: Search },
      { label: 'Alerts Center', href: '/alerts', icon: AlertOctagon },
      { label: 'Analytics & Reports', href: '/analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'PLATFORM MANAGEMENT',
    items: [
      { label: 'Owner Management', href: '/owners', icon: Users },
      { label: 'Data Lifecycle', href: '/data-lifecycle', icon: UserX },
      { label: 'Property Management', href: '/properties', icon: Building2 },
      { label: 'Tenant Overview', href: '/tenants', icon: UserCheck },
      { label: 'KYC & Verification', href: '/kyc', icon: ShieldCheck },
    ],
  },
  {
    label: 'BUSINESS & REVENUE',
    items: [
      { label: 'Subscription Plans', href: '/plans', icon: Layers },
      { label: 'Subscriptions', href: '/subscriptions', icon: CreditCard },
      { label: 'Payments & Revenue', href: '/payments', icon: IndianRupee },
      { label: 'Coupons & Discounts', href: '/coupons', icon: TicketPercent },
    ],
  },
  {
    label: 'OPERATIONS',
    items: [
      { label: 'Support Tickets', href: '/tickets', icon: LifeBuoy },
      { label: 'Notifications', href: '/notifications', icon: Bell },
      { label: 'Announcements', href: '/announcements', icon: Megaphone },
      { label: 'Feature Management', href: '/features', icon: ToggleRight },
    ],
  },
  {
    label: 'SYSTEM & SECURITY',
    items: [
      { label: 'System Health', href: '/system-health', icon: Activity },
      { label: 'Failed Operations', href: '/operations/failed-jobs', icon: RotateCcw },
      { label: 'Application Logs', href: '/logs', icon: FileWarning },
      { label: 'Database & Backups', href: '/backups', icon: Database },
      { label: 'Audit Logs', href: '/audit-logs', icon: ScrollText },
      { label: 'Admin Staff & Roles', href: '/staff', icon: UserCog },
      { label: 'Settings', href: '/settings', icon: Settings },
    ],
  },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { admin, loading, logout } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!loading && !admin && !pathname.startsWith('/login')) {
      router.replace('/login');
    }
  }, [loading, admin, pathname, router]);

  if (pathname.startsWith('/login')) {
    return <>{children}</>;
  }

  if (loading || !admin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-900 text-white flex items-center justify-center animate-pulse">
            <Shield className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-600">Authenticating StayNest Control Center...</p>
        </div>
      </div>
    );
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-emerald-950 text-emerald-50">
      <div className="px-5 py-5 border-b border-emerald-900/80 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white text-emerald-900 flex items-center justify-center font-extrabold shadow-xs">
            S
          </div>
          <div>
            <p className="text-sm font-bold text-white tracking-wide">StayNest</p>
            <p className="text-[11px] font-medium text-emerald-300 uppercase tracking-wider">Super Admin</p>
          </div>
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-emerald-400/80">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(item.href + '/');
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-white text-emerald-950 font-semibold shadow-xs'
                        : 'text-emerald-100/80 hover:bg-emerald-900/70 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-800' : 'text-emerald-300'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-emerald-900/80 bg-emerald-950/80">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-emerald-800 text-white flex items-center justify-center text-xs font-bold">
            {admin.fullName?.charAt(0) || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{admin.fullName}</p>
            <p className="text-[11px] text-emerald-300 truncate">{admin.role.replace(/_/g, ' ')}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-900/80 hover:bg-emerald-800 text-xs font-semibold text-emerald-100 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 h-full">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              Platform Control Center
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline font-medium text-slate-700">{admin.email}</span>
            <Link
              href="/settings"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
            >
              Security & Sessions
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
