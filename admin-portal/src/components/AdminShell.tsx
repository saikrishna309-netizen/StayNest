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
  Smartphone,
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
      { label: 'App Users & Logins', href: '/app-logins', icon: Smartphone },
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
    <div className="flex flex-col h-full bg-white/80 backdrop-blur-xl border-r border-orange-200/70 text-slate-800">
      <div className="px-5 py-5 border-b border-orange-100 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="StayNest"
            className="w-9 h-9 rounded-xl object-contain bg-orange-50 p-1 border border-orange-200 shadow-xs"
          />
          <div>
            <p className="text-sm font-extrabold text-slate-900 tracking-wide">StayNest</p>
            <p className="text-[11px] font-bold text-orange-600 uppercase tracking-wider">Super Admin</p>
          </div>
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-orange-50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-orange-700/70">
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
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                      active
                        ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white font-semibold shadow-sm shadow-orange-500/20'
                        : 'text-slate-700 hover:bg-orange-50/90 hover:text-orange-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-orange-600'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-orange-100 bg-orange-50/50">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-orange-600 text-white flex items-center justify-center text-xs font-bold">
            {admin.fullName?.charAt(0) || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{admin.fullName}</p>
            <p className="text-[11px] text-orange-700 truncate">{admin.role.replace(/_/g, ' ')}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-orange-100 border border-orange-200 text-xs font-semibold text-orange-900 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-amber-50/60 to-white flex relative">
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
          <div className="flex-1 bg-slate-900/40 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/75 backdrop-blur-xl border-b border-orange-200/60 px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-orange-50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold uppercase tracking-wider text-orange-800 bg-orange-100/80 border border-orange-200 px-3 py-1 rounded-full">
              Platform Control Center
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline font-medium text-slate-700">{admin.email}</span>
            <Link
              href="/settings"
              className="px-3 py-1.5 rounded-xl border border-orange-200 bg-white/80 hover:bg-orange-50 text-slate-700 font-semibold"
            >
              Security &amp; Sessions
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
