'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Smartphone,
  Users,
  Activity,
  Clock,
  RefreshCw,
  Eye,
  Building2,
  CheckCircle2,
} from 'lucide-react';
import { adminApi, formatDate, formatDateTime } from '@/lib/api';
import { AlertBanner, EmptyState, KpiCard, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface AppUserRow {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  role: string;
  status: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  profileComplete: boolean;
  loginCount: number;
  lastLoginAt?: string | null;
  lastPlatform?: string | null;
  lastAppVersion?: string | null;
  lastDeviceInfo?: string | null;
  lastLoginIp?: string | null;
  createdAt: string;
  businessName?: string | null;
  kycStatus?: string | null;
  propertyCount: number;
  planTier?: string | null;
  subscriptionStatus?: string | null;
  planName?: string | null;
  trialDaysLeft: number;
  trialExpired: boolean;
}

interface LoginEventRow {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  role: string;
  loginMethod: string;
  platform: string;
  appVersion?: string | null;
  deviceInfo?: string | null;
  ipAddress?: string | null;
  createdAt: string;
}

interface AppLoginsKpis {
  totalUsers: number;
  loggedIn24h: number;
  totalLoginEvents: number;
  androidUsers: number;
  iosUsers: number;
  pendingOnboardingUsers: number;
}

export default function AppLoginsPage() {
  const [viewTab, setViewTab] = useState<'USERS' | 'HISTORY'>('USERS');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('ALL');
  const [platform, setPlatform] = useState('ALL');
  const [onboarding, setOnboarding] = useState('ALL');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<AppUserRow[]>([]);
  const [recentLogins, setRecentLogins] = useState<LoginEventRow[]>([]);
  const [kpis, setKpis] = useState<AppLoginsKpis>({
    totalUsers: 0,
    loggedIn24h: 0,
    totalLoginEvents: 0,
    androidUsers: 0,
    iosUsers: 0,
    pendingOnboardingUsers: 0,
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        search,
        role,
        platform,
        onboarding,
        page: String(page),
        size: '20',
      });
      const res = await adminApi<{
        kpis: AppLoginsKpis;
        items: AppUserRow[];
        total: number;
        recentLogins: LoginEventRow[];
      }>(`/app-logins?${qs.toString()}`);
      if (res.kpis) setKpis(res.kpis);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setRecentLogins(res.recentLogins || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load app logins');
    } finally {
      setLoading(false);
    }
  }, [search, role, platform, onboarding, page]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredHistory = recentLogins.filter((ev) => {
    if (role !== 'ALL' && ev.role !== role) return false;
    if (platform !== 'ALL' && (ev.platform || '').toUpperCase() !== platform) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (ev.fullName || '').toLowerCase().includes(q) ||
      (ev.phone || '').toLowerCase().includes(q) ||
      (ev.email || '').toLowerCase().includes(q) ||
      (ev.deviceInfo || '').toLowerCase().includes(q) ||
      (ev.ipAddress || '').toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <PageHeader
        title="App Users & Logins"
        subtitle="Track every user who installed the StayNests app and logged in with their details, device & onboarding state"
        actions={
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 shadow-2xs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {error && <AlertBanner type="error" message={error} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <KpiCard
          label="Total App Users"
          value={kpis.totalUsers}
          sub="Registered & signed-in accounts"
          icon={Users}
          accent="emerald"
        />
        <KpiCard
          label="Active (Last 24h)"
          value={kpis.loggedIn24h}
          sub="Users logged in today"
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          label="Android / iOS"
          value={`${kpis.androidUsers} / ${kpis.iosUsers}`}
          sub="Detected mobile installs"
          icon={Smartphone}
          accent="emerald"
        />
        <KpiCard
          label="Total Sign-Ins"
          value={kpis.totalLoginEvents}
          sub="Recorded login events"
          icon={Clock}
          accent="slate"
        />
        <KpiCard
          label="Pending Property"
          value={kpis.pendingOnboardingUsers}
          sub="Logged in, 0 PGs added yet"
          icon={Building2}
          accent="amber"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          onClick={() => setViewTab('USERS')}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${
            viewTab === 'USERS'
              ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Logged-In App Users ({total})
        </button>
        <button
          onClick={() => setViewTab('HISTORY')}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${
            viewTab === 'HISTORY'
              ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Recent Login Timeline ({filteredHistory.length})
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search by user name, phone, email, device model or IP..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(0);
          }}
          className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium bg-white"
        >
          <option value="ALL">All Roles</option>
          <option value="ROLE_OWNER">Owners (PG App)</option>
          <option value="ROLE_CUSTOMER">Customers</option>
        </select>
        <select
          value={platform}
          onChange={(e) => {
            setPlatform(e.target.value);
            setPage(0);
          }}
          className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium bg-white"
        >
          <option value="ALL">All Platforms</option>
          <option value="ANDROID">Android</option>
          <option value="IOS">iOS</option>
          <option value="WEB">Web</option>
          <option value="MOBILE_APP">Mobile App</option>
        </select>
        {viewTab === 'USERS' && (
          <select
            value={onboarding}
            onChange={(e) => {
              setOnboarding(e.target.value);
              setPage(0);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium bg-white"
          >
            <option value="ALL">All Onboarding</option>
            <option value="NO_PROPERTY">Logged In (No PG Yet)</option>
            <option value="HAS_PROPERTY">Has PG Added</option>
          </select>
        )}
      </div>

      {viewTab === 'USERS' ? (
        !loading && items.length === 0 ? (
          <EmptyState
            title="No matching app users found"
            description="Try clearing filters or search by a different phone number or name."
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">User & Business</th>
                    <th className="py-3 px-4">Phone & Email</th>
                    <th className="py-3 px-4">Device / App</th>
                    <th className="py-3 px-4">Sign-Ins & Last Active</th>
                    <th className="py-3 px-4">Onboarding & Trial</th>
                    <th className="py-3 px-4">Account</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {items.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">{u.fullName || 'PG Owner'}</p>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                            {u.role === 'ROLE_OWNER' ? 'OWNER' : u.role.replace('ROLE_', '')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {u.businessName || 'No business name yet'} • Joined {formatDate(u.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-800">{u.phone || '—'}</span>
                          {u.phoneVerified && (
                            <span title="OTP Verified">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">{u.email || '—'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-800">
                          {u.lastPlatform || 'MOBILE_APP'}
                          {u.lastAppVersion ? ` v${u.lastAppVersion}` : ''}
                        </span>
                        <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[180px]">
                          {u.lastDeviceInfo || 'Device metadata pending'}
                        </p>
                        {u.lastLoginIp && (
                          <p className="text-[11px] font-mono text-slate-400">{u.lastLoginIp}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800">
                          {u.loginCount || 0} {u.loginCount === 1 ? 'login' : 'logins'}
                        </p>
                        <p className="text-xs text-slate-500">{formatDateTime(u.lastLoginAt)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs font-semibold text-slate-800">
                          {u.propertyCount} {u.propertyCount === 1 ? 'PG' : 'PGs'} •{' '}
                          {u.profileComplete ? 'Profile Complete' : 'Profile Pending'}
                        </p>
                        <p className="text-xs mt-0.5">
                          {u.planName && u.subscriptionStatus === 'ACTIVE' ? (
                            <span className="text-emerald-700 font-semibold">
                              {u.planName} ({u.subscriptionStatus})
                            </span>
                          ) : u.trialExpired ? (
                            <span className="text-rose-600 font-semibold">Trial Ended</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">
                              Trial: {u.trialDaysLeft}d left
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.role === 'ROLE_OWNER' ? (
                          <Link
                            href={`/owners/${u.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">Customer</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {items.length} of {total} users
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  disabled={(page + 1) * 20 >= total}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )
      ) : filteredHistory.length === 0 ? (
        <EmptyState
          title="No login timeline events yet"
          description="New OTP logins, password logins, and app session launches will appear here in real time."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Contact Details</th>
                  <th className="py-3 px-4">Method & Platform</th>
                  <th className="py-3 px-4">Device & IP</th>
                  <th className="py-3 px-4 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredHistory.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                      {formatDateTime(ev.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{ev.fullName || 'PG Owner'}</p>
                      <p className="text-xs text-slate-400">{(ev.role || 'OWNER').replace('ROLE_', '')}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800">{ev.phone || '—'}</p>
                      <p className="text-xs text-slate-500">{ev.email || '—'}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 mr-1.5">
                        {ev.loginMethod}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {ev.platform}
                        {ev.appVersion ? ` v${ev.appVersion}` : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-slate-700">{ev.deviceInfo || '—'}</p>
                      <p className="text-[11px] font-mono text-slate-400">{ev.ipAddress || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {ev.role === 'ROLE_OWNER' ? (
                        <Link
                          href={`/owners/${ev.userId}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
