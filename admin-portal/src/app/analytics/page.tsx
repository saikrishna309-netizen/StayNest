'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { adminApi, downloadAdminCsv, formatINR } from '@/lib/api';
import { KpiCard, PageHeader } from '@/components/ui/Primitives';
import { BarChart3, Building2, IndianRupee, Users } from 'lucide-react';

export default function AnalyticsPage() {
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    propertyTrends: { month: string; count: number }[];
    revenueTrends: { month: string; revenueRupees: number }[];
    stateDistribution: { state: string; count: number }[];
  } | null>(null);

  useEffect(() => {
    adminApi('/dashboard/overview?range=30d').then((res) => setData(res as never)).catch(() => {});
  }, []);

  const k = data?.kpis || {};

  return (
    <div>
      <PageHeader
        title="Analytics & Reports"
        subtitle="Platform-wide growth, property distribution, and downloadable financial reports"
        actions={
          <button
            onClick={() => downloadAdminCsv('/payments/export.csv', 'staynest-platform-revenue.csv')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 hover:bg-emerald-950 text-white rounded-lg text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Export Revenue CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Owners" value={k.totalOwners ?? 0} icon={Users} accent="emerald" />
        <KpiCard label="Total Properties" value={k.totalProperties ?? 0} icon={Building2} accent="blue" />
        <KpiCard label="Occupancy Rate" value={k.totalBeds ? `${Math.round(((k.occupiedBeds || 0) / k.totalBeds) * 100)}%` : '0%'} icon={BarChart3} accent="amber" />
        <KpiCard label="Total Platform Revenue" value={formatINR(k.totalRevenuePaise)} icon={IndianRupee} accent="emerald" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Property Registration Trends</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.propertyTrends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Top Indian States by Properties</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.stateDistribution || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="state" width={110} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#064E3B" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
