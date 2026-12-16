'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { adminApi, formatDate, formatDateTime, formatINR } from '@/lib/api';
import {
  AlertBanner,
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  StatusBadge,
} from '@/components/ui/Primitives';

interface SubRow {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  planName: string;
  priceMonthlyPaise: number;
  status: string;
  planTier?: string;
  autopayStatus?: string;
  lastPaymentStatus?: string;
  gatewaySubscriptionId?: string;
  startDate: string;
  endDate: string;
  gracePeriodDays?: number;
  isComplimentary?: boolean;
  complimentaryReason?: string;
  scheduledCancelAt?: string;
}

interface AutopayOwnerRow {
  ownerId: string;
  ownerName: string;
  phone: string;
  email: string;
  planName: string;
  planCode: string;
  priceMonthlyPaise: number;
  subscriptionStatus?: string;
  planTier?: string;
  autopayStatus?: string;
  lastPaymentStatus?: string;
  gatewaySubscriptionId?: string;
  startDate?: string;
  nextBillingDate?: string;
  nextDebitDate?: string | null;
  expectedDebitPaise: number;
  trialEndDate: string;
  authenticated: boolean;
  paidForMonth: boolean;
  monthPaymentStatus: string;
  paymentMethod?: string;
  razorpayPaymentId?: string;
}

interface UpcomingDateGroup {
  date: string;
  count: number;
  totalPaise: number;
  owners: {
    ownerId: string;
    ownerName: string;
    phone: string;
    planName: string;
    stage: string;
    amountPaise: number;
  }[];
}

interface AutopaySummary {
  totalOwners: number;
  paidCount: number;
  autopayActiveCount: number;
  authenticatedCount: number;
  authenticatedAmountPaise: number;
  activePaidRecurringCount: number;
  activePaidRecurringPaise: number;
  expectedNextMonthPaise: number;
  collectedThisMonthPaise: number;
  notPaidOrFailedCount: number;
  cancelledCount: number;
  trialCount: number;
}

interface AdjustmentRow {
  id: string;
  ownerName: string;
  adminEmail: string;
  adjustmentType: string;
  reason: string;
  beforeState?: string;
  afterState?: string;
  createdAt: string;
}

export default function SubscriptionsPage() {
  const [tab, setTab] = useState<'forecast' | 'list' | 'adjustments'>('forecast');
  const [status, setStatus] = useState('ALL');
  const [forecastFilter, setForecastFilter] = useState('ALL');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [syncingRzp, setSyncingRzp] = useState(false);

  const [trackingOwners, setTrackingOwners] = useState<AutopayOwnerRow[]>([]);
  const [upcomingByDate, setUpcomingByDate] = useState<UpcomingDateGroup[]>([]);
  const [summary, setSummary] = useState<AutopaySummary>({
    totalOwners: 0,
    paidCount: 0,
    autopayActiveCount: 0,
    authenticatedCount: 0,
    authenticatedAmountPaise: 0,
    activePaidRecurringCount: 0,
    activePaidRecurringPaise: 0,
    expectedNextMonthPaise: 0,
    collectedThisMonthPaise: 0,
    notPaidOrFailedCount: 0,
    cancelledCount: 0,
    trialCount: 0,
  });

  const [items, setItems] = useState<SubRow[]>([]);
  const [plans, setPlans] = useState<{ id: string; name: string; priceMonthlyPaise: number; active: boolean }[]>([]);
  const [owners, setOwners] = useState<{ id: string; fullName: string; phone: string }[]>([]);
  const [autoPayOpen, setAutoPayOpen] = useState(false);
  const [autoPayOwnerId, setAutoPayOwnerId] = useState('');
  const [autoPayPlanId, setAutoPayPlanId] = useState('');
  const [autoPayUpi, setAutoPayUpi] = useState('');
  const [autoPayResult, setAutoPayResult] = useState<{ shortUrl?: string; upiId?: string } | null>(null);
  const [upgradeTarget, setUpgradeTarget] = useState<SubRow | null>(null);
  const [upgradePlanId, setUpgradePlanId] = useState('');
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [customSub, setCustomSub] = useState<SubRow | null>(null);
  const [customDate, setCustomDate] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [tracking, subs, adjs, planList, ownerList] = await Promise.all([
      adminApi<{
        summary: AutopaySummary;
        owners: AutopayOwnerRow[];
        upcomingByDate: UpcomingDateGroup[];
      }>(`/subscriptions/autopay-tracking?month=${month}`),
      adminApi<SubRow[]>(`/subscriptions?status=${status}`),
      adminApi<AdjustmentRow[]>('/subscriptions/adjustments'),
      adminApi<{ id: string; name: string; priceMonthlyPaise: number; active: boolean }[]>('/plans'),
      adminApi<{ items: { id: string; fullName: string; phone: string }[] }>('/owners?size=50'),
    ]);

    if (tracking?.summary) setSummary(tracking.summary);
    setTrackingOwners(tracking?.owners || []);
    setUpcomingByDate(tracking?.upcomingByDate || []);
    setItems(subs);
    setAdjustments(adjs);
    const activePlans = planList.filter((p) => p.active);
    setPlans(activePlans);
    setOwners(ownerList.items || []);
    if (activePlans[0] && !autoPayPlanId) setAutoPayPlanId(activePlans[0].id);
    if (ownerList.items?.[0] && !autoPayOwnerId) setAutoPayOwnerId(ownerList.items[0].id);
  }, [month, status, autoPayOwnerId, autoPayPlanId]);

  const handleSyncRazorpay = async () => {
    setSyncingRzp(true);
    try {
      const res = await adminApi<{ checked: number; synced: number; authenticatedFound: number }>(
        '/subscriptions/sync-razorpay',
        { method: 'POST' }
      );
      setMsg(
        `Synced with Razorpay: checked ${res.checked || 0} mandates, updated ${res.synced || 0} (${res.authenticatedFound || 0} Authenticated).`
      );
      await load();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Could not sync Razorpay mandates');
    } finally {
      setSyncingRzp(false);
    }
  };

  const sendAutoPay = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminApi<{ shortUrl?: string; upiId?: string }>('/subscriptions/send-autopay', {
      method: 'POST',
      body: JSON.stringify({ ownerId: autoPayOwnerId, planId: autoPayPlanId, upiId: autoPayUpi }),
    });
    setAutoPayResult(res);
    setMsg(`Razorpay UPI AutoPay request created for ${autoPayUpi}.`);
    load();
  };

  const applyPlanChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeTarget || !upgradePlanId) return;
    await adminApi(`/subscriptions/${upgradeTarget.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        planId: upgradePlanId,
        status: 'ACTIVE',
        reason: reason || 'Plan upgraded/changed by Super Admin',
      }),
    });
    setUpgradeTarget(null);
    setReason('');
    setMsg('Owner subscription plan updated and synced with mobile app.');
    load();
  };

  useEffect(() => {
    load();
  }, [load]);

  const extendSub = async (id: string, days: number) => {
    await adminApi(`/subscriptions/${id}/extend`, {
      method: 'PATCH',
      body: JSON.stringify({ days, reason: `Manual +${days} days extension` }),
    });
    setMsg(`Extended by ${days} days and logged.`);
    load();
  };

  const applyCustomExpiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSub || !customDate) return;
    await adminApi(`/subscriptions/${customSub.id}/extend`, {
      method: 'PATCH',
      body: JSON.stringify({ customExpiryDate: customDate, reason: reason || 'Custom expiry override' }),
    });
    setCustomSub(null);
    setCustomDate('');
    setReason('');
    setMsg('Custom expiry applied and logged.');
    load();
  };

  const setSubStatus = async (id: string, nextStatus: string) => {
    await adminApi(`/subscriptions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, reason: `Status changed to ${nextStatus}` }),
    });
    setMsg(`Subscription status changed to ${nextStatus}.`);
    load();
  };

  const filteredForecastOwners = trackingOwners.filter((o) => {
    if (forecastFilter === 'AUTHENTICATED') return o.authenticated;
    if (forecastFilter === 'PAID') return o.monthPaymentStatus === 'PAID';
    if (forecastFilter === 'TRIAL_NO_AUTOPAY') return o.monthPaymentStatus === 'IN_FREE_TRIAL_NO_AUTOPAY';
    if (forecastFilter === 'FAILED') return o.monthPaymentStatus === 'FAILED';
    if (forecastFilter === 'CANCELLED') return o.monthPaymentStatus === 'CANCELLED';
    return true;
  });

  return (
    <div>
      <PageHeader
        title="Subscriptions & AutoPay Revenue Forecast"
        subtitle="Track Authenticated pre-trial mandates, exact upcoming deduction dates & expected next-month revenue"
        actions={
          <>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            />
            <button
              onClick={handleSyncRazorpay}
              disabled={syncingRzp}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingRzp ? 'animate-spin' : ''}`} />
              {syncingRzp ? 'Syncing Razorpay...' : 'Sync Razorpay Live'}
            </button>
            <button
              onClick={() => {
                setAutoPayResult(null);
                setAutoPayOpen(true);
              }}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-orange-600 text-white"
            >
              Send UPI AutoPay
            </button>
          </>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      {/* Revenue & Authenticated KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KpiCard
          label="Authenticated (Pre-Trial)"
          value={`${summary.authenticatedCount} users`}
          sub={`${formatINR(summary.authenticatedAmountPaise)} scheduled to auto-deduct`}
          icon={ShieldCheck}
          accent="blue"
        />
        <KpiCard
          label="Active Paid AutoPay"
          value={`${summary.activePaidRecurringCount} users`}
          sub={`${formatINR(summary.activePaidRecurringPaise)}/mo active recurring`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Expected Next Cycle Total"
          value={formatINR(summary.expectedNextMonthPaise)}
          sub={`From ${summary.authenticatedCount + summary.activePaidRecurringCount} AutoPay mandates`}
          icon={IndianRupee}
          accent="emerald"
        />
        <KpiCard
          label={`Collected (${month})`}
          value={formatINR(summary.collectedThisMonthPaise)}
          sub={`${summary.paidCount} paid • ${summary.cancelledCount} cancelled • ${summary.notPaidOrFailedCount} pending/failed`}
          icon={CalendarClock}
          accent="amber"
        />
      </div>

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <button
          onClick={() => setTab('forecast')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
            tab === 'forecast'
              ? 'bg-emerald-900 text-white border-emerald-900'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Authenticated & Debit Schedule ({trackingOwners.length})
        </button>
        <button
          onClick={() => setTab('list')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
            tab === 'list'
              ? 'bg-emerald-900 text-white border-emerald-900'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Subscription Records ({items.length})
        </button>
        <button
          onClick={() => setTab('adjustments')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
            tab === 'adjustments'
              ? 'bg-emerald-900 text-white border-emerald-900'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Adjustment History ({adjustments.length})
        </button>

        {tab === 'list' && (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="ml-auto px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="PAUSED">Paused</option>
            <option value="EXPIRED">Expired</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        )}
      </div>

      {tab === 'forecast' ? (
        <div className="space-y-5">
          {/* Date-by-date upcoming deduction strip */}
          {upcomingByDate.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Upcoming Auto-Debit Schedule by Date
                  </h3>
                </div>
                <span className="text-xs font-semibold text-emerald-700">
                  Total Forecast: {formatINR(summary.expectedNextMonthPaise)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {upcomingByDate.map((grp) => (
                  <div
                    key={grp.date}
                    className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{formatDate(grp.date)}</span>
                      <span className="text-xs font-extrabold text-blue-700">{formatINR(grp.totalPaise)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {grp.count} {grp.count === 1 ? 'owner' : 'owners'}:{' '}
                      {grp.owners.map((o) => o.ownerName).slice(0, 2).join(', ')}
                      {grp.owners.length > 2 ? ` +${grp.owners.length - 2}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filter pills */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'ALL', label: `All Owners (${trackingOwners.length})` },
              { id: 'AUTHENTICATED', label: `Authenticated (${summary.authenticatedCount})` },
              { id: 'PAID', label: `Paid / Active (${summary.paidCount})` },
              { id: 'TRIAL_NO_AUTOPAY', label: 'Free Trial (No AutoPay)' },
              { id: 'CANCELLED', label: `Cancelled (${summary.cancelledCount})` },
              { id: 'FAILED', label: 'Failed / Pending' },
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setForecastFilter(pill.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  forecastFilter === pill.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {filteredForecastOwners.length === 0 ? (
            <EmptyState
              title="No matching subscriptions in this filter"
              description="Try switching filter pills or clicking Sync Razorpay Live above."
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Owner</th>
                      <th className="py-3 px-4">Plan & Monthly Rate</th>
                      <th className="py-3 px-4">Mandate Stage</th>
                      <th className="py-3 px-4">Next Deduction Date</th>
                      <th className="py-3 px-4">Expected Next Debit</th>
                      <th className="py-3 px-4">Razorpay Mandate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredForecastOwners.map((o) => (
                      <tr key={o.ownerId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <Link href={`/owners/${o.ownerId}`} className="font-semibold text-slate-900 hover:underline">
                            {o.ownerName}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {o.phone} • {o.email}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-800">{o.planName}</p>
                          <p className="text-xs text-slate-500">
                            {o.priceMonthlyPaise > 0 ? `${formatINR(o.priceMonthlyPaise)}/mo` : 'Free Trial (₹0 today)'}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {o.authenticated ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              Authenticated (Will Auto-Debit)
                            </span>
                          ) : o.monthPaymentStatus === 'PAID' ? (
                            <StatusBadge status="ACTIVE" />
                          ) : o.monthPaymentStatus === 'IN_FREE_TRIAL_NO_AUTOPAY' ? (
                            <StatusBadge status="TRIAL" />
                          ) : (
                            <StatusBadge status={o.monthPaymentStatus} />
                          )}
                          <p className="text-[11px] text-slate-400 mt-1">
                            Trial ends: {formatDate(o.trialEndDate)}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {o.nextDebitDate ? (
                            <p className="font-bold text-slate-900">{formatDate(o.nextDebitDate)}</p>
                          ) : (
                            <span className="text-xs text-slate-400">No AutoPay scheduled</span>
                          )}
                          <p className="text-[11px] text-slate-400">
                            {o.paymentMethod ? `via ${o.paymentMethod}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          {o.expectedDebitPaise > 0 ? (
                            <span className="font-extrabold text-emerald-700">
                              {formatINR(o.expectedDebitPaise)}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono text-xs text-slate-700">
                            {o.gatewaySubscriptionId || '—'}
                          </p>
                          {o.razorpayPaymentId && (
                            <p className="font-mono text-[11px] text-slate-400">{o.razorpayPaymentId}</p>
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
      ) : tab === 'list' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Owner</th>
                  <th className="py-3 px-4">Plan & Mandate</th>
                  <th className="py-3 px-4">Period / Next Debit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{s.ownerName}</p>
                      <p className="text-xs text-slate-500">
                        {s.ownerPhone ? `${s.ownerPhone} • ` : ''}
                        {s.ownerEmail}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium">
                        {s.planName} ({formatINR(s.priceMonthlyPaise)}/mo)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Tier: {s.planTier || '—'} • AutoPay: {s.autopayStatus || 'NONE'}
                        {s.gatewaySubscriptionId ? ` (${s.gatewaySubscriptionId})` : ''}
                      </p>
                      {s.isComplimentary && (
                        <span className="text-[11px] font-semibold text-teal-700">
                          Complimentary: {s.complimentaryReason}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">
                        Next Debit: {formatDate(s.endDate)}
                      </p>
                      <p className="text-slate-400">
                        {s.startDate} → {s.endDate} • Grace: {s.gracePeriodDays ?? 3}d
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      {s.lastPaymentStatus === 'MANDATE_AUTHORIZED' && s.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          AUTHENTICATED
                        </span>
                      ) : (
                        <StatusBadge status={s.status} />
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      <button
                        onClick={() => {
                          setUpgradeTarget(s);
                          setUpgradePlanId(plans[0]?.id || '');
                        }}
                        className="px-2 py-1 rounded bg-orange-50 text-orange-800 text-xs font-semibold"
                      >
                        Upgrade/Plan
                      </button>
                      {[7, 15, 30, 90].map((d) => (
                        <button
                          key={d}
                          onClick={() => extendSub(s.id, d)}
                          className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 text-xs font-semibold"
                        >
                          +{d}d
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          setCustomSub(s);
                          setCustomDate(s.endDate);
                        }}
                        className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-xs font-semibold"
                      >
                        Custom
                      </button>
                      {s.status === 'ACTIVE' ? (
                        <button
                          onClick={() => setSubStatus(s.id, 'PAUSED')}
                          className="px-2 py-1 rounded bg-amber-50 text-amber-800 text-xs font-semibold"
                        >
                          Pause
                        </button>
                      ) : (
                        <button
                          onClick={() => setSubStatus(s.id, 'ACTIVE')}
                          className="px-2 py-1 rounded bg-emerald-800 text-white text-xs font-semibold"
                        >
                          Resume
                        </button>
                      )}
                      {s.status !== 'CANCELLED' && (
                        <button
                          onClick={() => setSubStatus(s.id, 'CANCELLED')}
                          className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Admin</th>
                <th className="py-3 px-4">Type & Reason</th>
                <th className="py-3 px-4">Before → After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {adjustments.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(a.createdAt)}</td>
                  <td className="py-3 px-4 font-semibold">{a.ownerName || '—'}</td>
                  <td className="py-3 px-4 text-xs">{a.adminEmail}</td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-xs font-bold text-emerald-800">{a.adjustmentType}</span>
                    <p className="text-xs text-slate-600">{a.reason}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {a.beforeState || '—'} → {a.afterState || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={autoPayOpen} onClose={() => setAutoPayOpen(false)} title="Send Razorpay UPI AutoPay Request">
        <form onSubmit={sendAutoPay} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Owner</label>
            <select
              value={autoPayOwnerId}
              onChange={(e) => setAutoPayOwnerId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            >
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName} ({o.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Plan</label>
            <select
              value={autoPayPlanId}
              onChange={(e) => setAutoPayPlanId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatINR(p.priceMonthlyPaise)}/mo)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Customer UPI ID</label>
            <input
              required
              placeholder="e.g. 9876543210@ybl"
              value={autoPayUpi}
              onChange={(e) => setAutoPayUpi(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </div>
          {autoPayResult?.shortUrl && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
              <p className="font-bold text-emerald-900">Razorpay AutoPay Link Ready:</p>
              <p className="font-mono break-all text-emerald-800">{autoPayResult.shortUrl}</p>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAutoPayOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">
              Close
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 text-white font-semibold">
              Send AutoPay Request
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!upgradeTarget}
        onClose={() => setUpgradeTarget(null)}
        title={`Upgrade / Change Plan — ${upgradeTarget?.ownerName || ''}`}
      >
        <form onSubmit={applyPlanChange} className="space-y-3 text-sm">
          <select
            value={upgradePlanId}
            onChange={(e) => setUpgradePlanId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatINR(p.priceMonthlyPaise)}/mo)
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Reason (e.g. Upgraded to ₹399 Unlimited)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUpgradeTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 text-white font-semibold">
              Apply Plan
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!customSub} onClose={() => setCustomSub(null)} title="Set Custom Expiry Date">
        <form onSubmit={applyCustomExpiry} className="space-y-3 text-sm">
          <input
            type="date"
            required
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          />
          <input
            required
            placeholder="Reason for custom expiry"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCustomSub(null)} className="px-4 py-2 rounded-lg bg-slate-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">
              Apply
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
