'use client';

import React, { useEffect, useState } from 'react';
import { Download, IndianRupee, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import { adminApi, downloadAdminCsv, formatDateTime, formatINR } from '@/lib/api';
import { AlertBanner, KpiCard, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface FinanceResp {
  summary: Record<string, number>;
  transactions: {
    id: string;
    ownerName: string;
    ownerEmail: string;
    planName: string;
    amountPaise: number;
    gstPaise: number;
    status: string;
    paymentGateway: string;
    gatewayTxnId: string;
    invoiceNumber: string;
    refundStatus: string;
    createdAt: string;
  }[];
}

export default function PaymentsPage() {
  const [data, setData] = useState<FinanceResp | null>(null);
  const [msg, setMsg] = useState('');

  const load = () => adminApi<FinanceResp>('/payments/overview').then(setData).catch(() => {});
  useEffect(() => { load(); }, []);

  const handleRefund = async (id: string) => {
    await adminApi(`/payments/${id}/refund`, {
      method: 'PATCH',
      body: JSON.stringify({ refundStatus: 'REFUNDED', reason: 'Processed by Super Admin' }),
    });
    setMsg('Refund processed and logged.');
    load();
  };

  const s = data?.summary || {};

  return (
    <div>
      <PageHeader
        title="Platform Payments & Revenue"
        subtitle="StayNest SaaS subscription collections, GST invoices & refunds (strictly separate from tenant rent)"
        actions={
          <button
            onClick={() => downloadAdminCsv('/payments/export.csv', 'staynest-platform-revenue.csv')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Revenue" value={formatINR(s.totalRevenuePaise)} sub={`GST: ${formatINR(s.totalGstPaise)}`} icon={IndianRupee} accent="emerald" />
        <KpiCard label="Monthly Collections" value={formatINR(s.monthlyRevenuePaise)} sub={`Today: ${formatINR(s.todayRevenuePaise)}`} icon={CheckCircle2} accent="emerald" />
        <KpiCard label="Annual Collections" value={formatINR(s.annualRevenuePaise)} sub={`${s.successfulCount ?? 0} successful txns`} icon={IndianRupee} accent="blue" />
        <KpiCard label="Pending / Failed / Refunds" value={`${s.pendingCount ?? 0} / ${s.failedCount ?? 0}`} sub={`${s.refundRequestsCount ?? 0} refund requests`} icon={AlertTriangle} accent="amber" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Invoice / Txn ID</th>
              <th className="py-3 px-4">Owner</th>
              <th className="py-3 px-4">Plan</th>
              <th className="py-3 px-4">Amount + GST</th>
              <th className="py-3 px-4">Gateway</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4 text-right">Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.transactions || []).map((t) => (
              <tr key={t.id}>
                <td className="py-3 px-4 font-mono text-xs">
                  <p className="font-semibold text-slate-900">{t.invoiceNumber || '—'}</p>
                  <p className="text-slate-400">{t.gatewayTxnId || t.id.slice(0, 8)}</p>
                </td>
                <td className="py-3 px-4">
                  <p className="font-semibold">{t.ownerName || 'Owner'}</p>
                  <p className="text-xs text-slate-500">{t.ownerEmail}</p>
                </td>
                <td className="py-3 px-4">{t.planName || '—'}</td>
                <td className="py-3 px-4">
                  <strong>{formatINR(t.amountPaise)}</strong>
                  <p className="text-xs text-slate-400">GST {formatINR(t.gstPaise)}</p>
                </td>
                <td className="py-3 px-4 text-xs font-semibold">{t.paymentGateway}</td>
                <td className="py-3 px-4"><StatusBadge status={t.status} /></td>
                <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(t.createdAt)}</td>
                <td className="py-3 px-4 text-right">
                  {t.status === 'SUCCESS' && (
                    <button onClick={() => handleRefund(t.id)} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold">
                      <RotateCcw className="w-3 h-3 inline mr-1" />Refund
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
