'use client';

import React, { useEffect, useState } from 'react';
import { Download, IndianRupee, CheckCircle2, AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { adminApi, downloadAdminCsv, formatDate, formatDateTime, formatINR } from '@/lib/api';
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

interface AutopayTrackingResp {
  month: string;
  summary: {
    totalOwners?: number;
    paidCount?: number;
    autopayActiveCount?: number;
    authenticatedCount?: number;
    authenticatedAmountPaise?: number;
    expectedNextMonthPaise?: number;
    notPaidOrFailedCount?: number;
    cancelledCount?: number;
    trialCount?: number;
  };
  owners: {
    ownerId: string;
    ownerName: string;
    phone?: string;
    email?: string;
    planName?: string;
    planCode?: string;
    planTier?: string;
    subscriptionStatus?: string;
    autopayStatus?: string;
    autopayActivated?: boolean;
    authenticated?: boolean;
    expectedDebitPaise?: number;
    gatewaySubscriptionId?: string;
    trialEndDate?: string;
    nextBillingDate?: string;
    nextDebitDate?: string | null;
    paidForMonth?: boolean;
    monthPaymentStatus?: string;
    paymentMethod?: string;
    razorpayPaymentId?: string;
    razorpayOrderId?: string;
    failureReason?: string;
  }[];
}

export default function PaymentsPage() {
  const [data, setData] = useState<FinanceResp | null>(null);
  const [tracking, setTracking] = useState<AutopayTrackingResp | null>(null);
  const [trackingMonth, setTrackingMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [trackingFilter, setTrackingFilter] = useState<'ALL' | 'AUTHENTICATED' | 'PRO_TRIAL' | 'AUTOPAY_ACTIVE' | 'PAID' | 'FAILED' | 'CANCELLED'>('ALL');
  const [syncingRzp, setSyncingRzp] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => {
    adminApi<FinanceResp>('/payments/overview').then(setData).catch(() => {});
    adminApi<AutopayTrackingResp>(`/subscriptions/autopay-tracking?month=${trackingMonth}`).then(setTracking).catch(() => {});
  };

  const syncRazorpayLive = async () => {
    setSyncingRzp(true);
    try {
      const res = await adminApi<{ authenticatedFound?: number; synced?: number }>('/subscriptions/sync-razorpay', { method: 'POST' });
      setMsg(`Synced Razorpay Live: ${res.authenticatedFound ?? 0} Authenticated mandate(s), ${res.synced ?? 0} record(s) updated.`);
      load();
    } catch {
      setMsg('Failed to sync live Razorpay subscriptions.');
    } finally {
      setSyncingRzp(false);
    }
  };
  useEffect(() => { load(); }, [trackingMonth]);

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

      {/* Owner Pro Trial, AutoPay & Monthly Payment Tracking */}
      <div className="mt-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Owner Pro Trial, AutoPay & Plan Tracking</h2>
            <p className="text-xs text-slate-500">Track who is in Pro Trial, who has AutoPay activated, and who paid or failed for the month.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={syncRazorpayLive}
              disabled={syncingRzp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingRzp ? 'animate-spin' : ''}`} />
              {syncingRzp ? 'Syncing...' : 'Sync Razorpay Live'}
            </button>
            <input
              type="month"
              value={trackingMonth}
              onChange={(e) => setTrackingMonth(e.target.value)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
            />
          </div>
        </div>

        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-full bg-slate-200 text-slate-800">Total: {tracking?.summary?.totalOwners ?? 0}</span>
            <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
              Authenticated: {tracking?.summary?.authenticatedCount ?? 0} ({formatINR(tracking?.summary?.authenticatedAmountPaise ?? 0)})
            </span>
            <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">Pro Trial: {tracking?.summary?.trialCount ?? 0}</span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
              AutoPay Active: {tracking?.summary?.autopayActiveCount ?? 0} (Next: {formatINR(tracking?.summary?.expectedNextMonthPaise ?? 0)})
            </span>
            <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-800">Paid ({trackingMonth}): {tracking?.summary?.paidCount ?? 0}</span>
            <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">Failed/Not Paid: {tracking?.summary?.notPaidOrFailedCount ?? 0}</span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">Cancelled: {tracking?.summary?.cancelledCount ?? 0}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'AUTHENTICATED', 'AUTOPAY_ACTIVE', 'PRO_TRIAL', 'PAID', 'FAILED', 'CANCELLED'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTrackingFilter(f)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                  trackingFilter === f ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Owner</th>
              <th className="py-3 px-4">Plan & Tier</th>
              <th className="py-3 px-4">AutoPay</th>
              <th className="py-3 px-4">Month Status</th>
              <th className="py-3 px-4">Method & Order/Txn ID</th>
              <th className="py-3 px-4">Trial End / Next Debit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(tracking?.owners || [])
              .filter((o) => {
                if (trackingFilter === 'ALL') return true;
                if (trackingFilter === 'AUTHENTICATED') return o.authenticated === true || o.monthPaymentStatus === 'AUTHENTICATED';
                if (trackingFilter === 'PRO_TRIAL') return o.monthPaymentStatus === 'AUTHENTICATED' || o.monthPaymentStatus === 'TRIAL_MANDATE_READY' || o.monthPaymentStatus === 'IN_FREE_TRIAL_NO_AUTOPAY' || o.planTier === 'PRO_TRIAL';
                if (trackingFilter === 'AUTOPAY_ACTIVE') return o.autopayActivated === true || o.autopayStatus === 'ACTIVE' || o.authenticated === true;
                if (trackingFilter === 'PAID') return o.paidForMonth === true;
                if (trackingFilter === 'FAILED') return o.monthPaymentStatus === 'FAILED' || o.monthPaymentStatus === 'NOT_PAID_YET';
                if (trackingFilter === 'CANCELLED') return o.monthPaymentStatus === 'CANCELLED';
                return true;
              })
              .map((o) => (
                <tr key={o.ownerId}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{o.ownerName || 'Owner'}</p>
                    <p className="text-xs text-slate-500">{o.phone || o.email || '—'}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-800">{o.planName || 'Free Trial'}</p>
                    <p className="text-xs text-slate-500">
                      {o.planCode || 'PRO_149'} • {o.planTier || 'PRO_TRIAL'}
                      {(o.expectedDebitPaise || 0) > 0 ? ` • Next: ${formatINR(o.expectedDebitPaise)}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={o.autopayStatus || 'NONE'} />
                  </td>
                  <td className="py-3 px-4">
                    {o.authenticated ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        AUTHENTICATED
                      </span>
                    ) : (
                      <StatusBadge status={o.monthPaymentStatus || 'IN_FREE_TRIAL_NO_AUTOPAY'} />
                    )}
                    {o.failureReason && <p className="text-[11px] text-rose-600 mt-0.5">{o.failureReason}</p>}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    <p className="text-slate-700">{o.paymentMethod || '—'}</p>
                    <p className="text-slate-400">{o.razorpayOrderId || o.razorpayPaymentId || o.gatewaySubscriptionId || '—'}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <p>Trial End: {o.trialEndDate ? formatDate(o.trialEndDate) : '—'}</p>
                    <p className="font-semibold text-slate-800">
                      Next Debit: {(o.nextDebitDate || o.nextBillingDate) ? formatDate(o.nextDebitDate || o.nextBillingDate) : '—'}
                    </p>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
