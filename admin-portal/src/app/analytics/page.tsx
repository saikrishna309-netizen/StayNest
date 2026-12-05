'use client';

import React, { useEffect, useState } from 'react';
import { Download, BarChart3, Building2, IndianRupee, Users, TrendingUp, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { adminApi, downloadAdminCsv, formatINR } from '@/lib/api';
import { KpiCard, PageHeader } from '@/components/ui/Primitives';

interface FinanceAnalytics {
  metrics: Record<string, number>;
  revenueByPlan: { planName: string; revenuePaise: number; txnCount: number }[];
  couponUsage: { code: string; discountType: string; discountValue: number; usedCount: number; maxUses: number }[];
}

export default function AnalyticsPage() {
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    propertyTrends: { month: string; count: number }[];
    stateDistribution: { state: string; count: number }[];
  } | null>(null);
  const [fin, setFin] = useState<FinanceAnalytics | null>(null);

  useEffect(() => {
    adminApi('/dashboard/overview?range=30d').then((res) => setData(res as never)).catch(() => {});
    adminApi<FinanceAnalytics>('/analytics/finance').then(setFin).catch(() => {});
  }, []);

  const k = data?.kpis || {};
  const fm = fin?.metrics || {};

  return (
    <div>
      <PageHeader
        title="Financial & Platform Analytics"
        subtitle="SaaS MRR, ARR, conversion, churn, renewal & GST analytics (strictly separate from tenant rent)"
        actions={
          <button
            onClick={() => downloadAdminCsv('/payments/export.csv', 'staynest-platform-revenue.csv')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 hover:bg-emerald-950 text-white rounded-lg text-sm font-semibold"
          >
            <Download className="w-4 h-4" /> Export Revenue CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="SaaS MRR / ARR" value={formatINR(fm.mrrPaise)} sub={`ARR: ${formatINR(fm.arrPaise)}`} icon={IndianRupee} accent="emerald" />
        <KpiCard label="Conversion / Renewal" value={`${fm.conversionRatePct ?? 0}%`} sub={`Renewal: ${fm.renewalRatePct ?? 0}% • Churn: ${fm.churnRatePct ?? 0}%`} icon={TrendingUp} accent="blue" />
        <KpiCard label="GST & Refunds" value={formatINR(fm.totalGstPaise)} sub={`Refunded: ${formatINR(fm.totalRefundedPaise)}`} icon={BarChart3} accent="amber" />
        <KpiCard label="Failed Payment Rate" value={`${fm.failedPaymentRatePct ?? 0}%`} sub={`${k.totalOwners ?? 0} owners • ${k.totalProperties ?? 0} properties`} icon={AlertTriangle} accent="rose" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-4">Property Registration Trends</h3>
          <div className="h-64">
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
          <h3 className="text-sm font-bold text-slate-800 mb-4">Revenue by Subscription Plan</h3>
          <div className="space-y-3">
            {(fin?.revenueByPlan || []).map((r) => (
              <div key={r.planName} className="flex items-center justify-between text-sm border-b border-slate-100 pb-2">
                <div>
                  <p className="font-semibold text-slate-900">{r.planName}</p>
                  <p className="text-xs text-slate-400">{r.txnCount} transactions</p>
                </div>
                <span className="font-bold text-emerald-800">{formatINR(r.revenuePaise)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-800 mb-3">Coupon Usage Summary</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          {(fin?.couponUsage || []).map((c) => (
            <div key={c.code} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex justify-between">
              <span className="font-mono font-bold text-emerald-900">{c.code}</span>
              <span className="text-xs text-slate-600">{c.usedCount}/{c.maxUses} used</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
