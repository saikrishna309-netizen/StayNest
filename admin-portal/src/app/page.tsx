'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Building2,
  BedDouble,
  CreditCard,
  IndianRupee,
  UserCheck,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { adminApi, formatDate, formatINR } from '@/lib/api';
import { AlertBanner, KpiCard, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface DashboardData {
  kpis: Record<string, number>;
  ownerTrends: { month: string; count: number }[];
  propertyTrends: { month: string; count: number }[];
  revenueTrends: { month: string; revenueRupees: number }[];
  planDistribution: { name: string; value: number }[];
  propertyTypeDistribution: { name: string; value: number }[];
  stateDistribution: { state: string; count: number }[];
  recentOwners: { id: string; fullName: string; email: string; phone: string; status: string; createdAt: string }[];
  recentTransactions: { id: string; ownerName: string; planName: string; amountPaise: number; status: string; gateway: string; createdAt: string }[];
  recentTickets: { id: string; ticketNumber: string; subject: string; priority: string; status: string; ownerName: string; createdAt: string }[];
  healthAlerts: { id: string; level: string; module: string; endpoint: string; message: string; createdAt: string }[];
}

const PIE_COLORS = ['#065F46', '#10B981', '#0EA5E9', '#F59E0B', '#64748B'];

export default function DashboardPage() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      const res = await adminApi<DashboardData>(`/dashboard/overview?${qs.toString()}`);
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const k = data?.kpis || {};

  return (
    <div>
      <PageHeader
        title="Platform Overview"
        subtitle="Real-time StayNest ecosystem metrics across owners, properties, subscriptions & health"
        actions={
          <>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="custom">Custom Range</option>
            </select>
            {range === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            )}
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-sm font-semibold"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </>
        }
      />

      {error && <AlertBanner type="error" message={error} />}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <KpiCard
          label="Total Owners"
          value={k.totalOwners ?? 0}
          sub={`${k.activeOwners ?? 0} Active • ${k.inactiveOwners ?? 0} Inactive • ${k.suspendedOwners ?? 0} Suspended`}
          icon={Users}
          accent="emerald"
        />
        <KpiCard
          label="Total Properties"
          value={k.totalProperties ?? 0}
          sub={`PG: ${k.pgProperties ?? 0} • Hostel: ${k.hostelProperties ?? 0} • Co-Live: ${k.coLivingProperties ?? 0} • Rental: ${k.rentalBuildingProperties ?? 0}`}
          icon={Building2}
          accent="blue"
        />
        <KpiCard
          label="Registered Tenants"
          value={k.totalTenants ?? 0}
          sub="Across all properties"
          icon={UserCheck}
          accent="slate"
        />
        <KpiCard
          label="Bed Inventory"
          value={k.totalBeds ?? 0}
          sub={`${k.occupiedBeds ?? 0} Occupied • ${k.availableBeds ?? 0} Available`}
          icon={BedDouble}
          accent="amber"
        />
        <KpiCard
          label="Subscriptions"
          value={k.activeSubscriptions ?? 0}
          sub={`${k.trialSubscriptions ?? 0} Trial • ${k.expiredSubscriptions ?? 0} Expired`}
          icon={CreditCard}
          accent="emerald"
        />
        <KpiCard
          label="Platform MRR"
          value={formatINR(k.mrrPaise)}
          sub={`Total Rev: ${formatINR(k.totalRevenuePaise)}`}
          icon={IndianRupee}
          accent="emerald"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Owner Registration Trends</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.ownerTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#065F46" fill="#D1FAE5" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Monthly Subscription Revenue (₹)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenueTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="revenueRupees" fill="#065F46" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Subscription Plan Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data?.planDistribution || []} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {(data?.planDistribution || []).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Property Type Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data?.propertyTypeDistribution || []} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {(data?.propertyTypeDistribution || []).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Indian State Distribution</h3>
          <div className="space-y-2.5 max-h-56 overflow-y-auto">
            {(data?.stateDistribution || []).map((st, idx) => (
              <div key={idx} className="flex items-center justify-between text-sm">
                <span className="text-slate-700 font-medium">{st.state}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold text-xs">
                  {st.count} properties
                </span>
              </div>
            ))}
            {(!data?.stateDistribution || data.stateDistribution.length === 0) && (
              <p className="text-xs text-slate-400">No state distribution data available yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800">Recent Owner Registrations</h3>
            <Link href="/owners" className="text-xs font-semibold text-emerald-800 hover:underline">View all →</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentOwners || []).map((o) => (
              <Link key={o.id} href={`/owners/${o.id}`} className="py-2.5 flex items-center justify-between hover:bg-slate-50 px-2 rounded-lg">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{o.fullName}</p>
                  <p className="text-xs text-slate-500">{o.email} • {o.phone}</p>
                </div>
                <StatusBadge status={o.status} />
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800">Recent Subscription Transactions</h3>
            <Link href="/payments" className="text-xs font-semibold text-emerald-800 hover:underline">View all →</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentTransactions || []).map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{t.ownerName || 'Owner'}</p>
                  <p className="text-xs text-slate-500">{t.planName} • {formatDate(t.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{formatINR(t.amountPaise)}</p>
                  <StatusBadge status={t.status} />
                </div>
              </div>
            ))}
            {(!data?.recentTransactions || data.recentTransactions.length === 0) && (
              <p className="text-xs text-slate-400 py-4">No subscription transactions recorded yet.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800">Recent Support Tickets</h3>
            <Link href="/tickets" className="text-xs font-semibold text-emerald-800 hover:underline">View all →</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.recentTickets || []).map((t) => (
              <Link key={t.id} href="/tickets" className="py-2.5 flex items-center justify-between hover:bg-slate-50 px-2 rounded-lg">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{t.ticketNumber}: {t.subject}</p>
                  <p className="text-xs text-slate-500">{t.ownerName || 'Owner'} • {t.priority}</p>
                </div>
                <StatusBadge status={t.status} />
              </Link>
            ))}
            {(!data?.recentTickets || data.recentTickets.length === 0) && (
              <p className="text-xs text-slate-400 py-4">No support tickets found.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              System Health Alerts
            </h3>
            <Link href="/system-health" className="text-xs font-semibold text-emerald-800 hover:underline">System Health →</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.healthAlerts || []).map((a) => (
              <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">{a.module} • {a.endpoint || 'core'}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{a.message}</p>
                </div>
                <StatusBadge status={a.level} />
              </div>
            ))}
            {(!data?.healthAlerts || data.healthAlerts.length === 0) && (
              <p className="text-xs text-emerald-700 font-medium py-4">All systems nominal. No recent warnings or errors.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
