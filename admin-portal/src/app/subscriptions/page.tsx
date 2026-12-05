'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, formatDateTime, formatINR } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface SubRow {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  planName: string;
  priceMonthlyPaise: number;
  status: string;
  startDate: string;
  endDate: string;
  gracePeriodDays?: number;
  isComplimentary?: boolean;
  complimentaryReason?: string;
  scheduledCancelAt?: string;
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
  const [tab, setTab] = useState<'list' | 'adjustments'>('list');
  const [status, setStatus] = useState('ALL');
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
    const [subs, adjs, planList, ownerList] = await Promise.all([
      adminApi<SubRow[]>(`/subscriptions?status=${status}`),
      adminApi<AdjustmentRow[]>('/subscriptions/adjustments'),
      adminApi<{ id: string; name: string; priceMonthlyPaise: number; active: boolean }[]>('/plans'),
      adminApi<{ items: { id: string; fullName: string; phone: string }[] }>('/owners?size=50'),
    ]);
    setItems(subs);
    setAdjustments(adjs);
    const activePlans = planList.filter((p) => p.active);
    setPlans(activePlans);
    setOwners(ownerList.items || []);
    if (activePlans[0] && !autoPayPlanId) setAutoPayPlanId(activePlans[0].id);
    if (ownerList.items?.[0] && !autoPayOwnerId) setAutoPayOwnerId(ownerList.items[0].id);
  }, [status, autoPayOwnerId, autoPayPlanId]);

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
      body: JSON.stringify({ planId: upgradePlanId, status: 'ACTIVE', reason: reason || 'Plan upgraded/changed by Super Admin' }),
    });
    setUpgradeTarget(null);
    setReason('');
    setMsg('Owner subscription plan updated and synced with mobile app.');
    load();
  };

  useEffect(() => { load(); }, [load]);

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

  return (
    <div>
      <PageHeader
        title="Subscription Lifecycle Management"
        subtitle="Manage extensions (7/15/30/90d), custom expiry, complimentary entitlements, grace periods & adjustment history"
        actions={
          <>
            <button onClick={() => { setAutoPayResult(null); setAutoPayOpen(true); }} className="px-3 py-2 rounded-lg text-xs font-semibold bg-orange-600 text-white">
              Send UPI AutoPay
            </button>
            <button onClick={() => setTab('list')} className={`px-3 py-2 rounded-lg text-xs font-semibold ${tab === 'list' ? 'bg-emerald-900 text-white' : 'bg-white border border-slate-200'}`}>
              Subscriptions
            </button>
            <button onClick={() => setTab('adjustments')} className={`px-3 py-2 rounded-lg text-xs font-semibold ${tab === 'adjustments' ? 'bg-emerald-900 text-white' : 'bg-white border border-slate-200'}`}>
              Adjustment History ({adjustments.length})
            </button>
            {tab === 'list' && (
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium">
                <option value="ALL">All</option>
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
                <option value="PAUSED">Paused</option>
                <option value="EXPIRED">Expired</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            )}
          </>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      {tab === 'list' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Plan & Entitlement</th>
                <th className="py-3 px-4">Period / Grace</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{s.ownerName}</p>
                    <p className="text-xs text-slate-500">{s.ownerEmail}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium">{s.planName} ({formatINR(s.priceMonthlyPaise)}/mo)</p>
                    {s.isComplimentary && <span className="text-[11px] font-semibold text-teal-700">Complimentary: {s.complimentaryReason}</span>}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {s.startDate} → {s.endDate}
                    <p className="text-slate-400">Grace: {s.gracePeriodDays ?? 3}d</p>
                  </td>
                  <td className="py-3 px-4"><StatusBadge status={s.status} /></td>
                  <td className="py-3 px-4 text-right space-x-1">
                    <button
                      onClick={() => { setUpgradeTarget(s); setUpgradePlanId(plans[0]?.id || ''); }}
                      className="px-2 py-1 rounded bg-orange-50 text-orange-800 text-xs font-semibold"
                    >
                      Upgrade/Plan
                    </button>
                    {[7, 15, 30, 90].map((d) => (
                      <button key={d} onClick={() => extendSub(s.id, d)} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 text-xs font-semibold">+{d}d</button>
                    ))}
                    <button onClick={() => { setCustomSub(s); setCustomDate(s.endDate); }} className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-xs font-semibold">Custom</button>
                    {s.status === 'ACTIVE' ? (
                      <button onClick={() => setSubStatus(s.id, 'PAUSED')} className="px-2 py-1 rounded bg-amber-50 text-amber-800 text-xs font-semibold">Pause</button>
                    ) : (
                      <button onClick={() => setSubStatus(s.id, 'ACTIVE')} className="px-2 py-1 rounded bg-emerald-800 text-white text-xs font-semibold">Resume</button>
                    )}
                    {s.status !== 'CANCELLED' && (
                      <button onClick={() => setSubStatus(s.id, 'CANCELLED')} className="px-2 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold">Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
                  <td className="py-3 px-4 text-xs text-slate-500">{a.beforeState || '—'} → {a.afterState || '—'}</td>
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
            <select value={autoPayOwnerId} onChange={(e) => setAutoPayOwnerId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
              {owners.map((o) => (
                <option key={o.id} value={o.id}>{o.fullName} ({o.phone})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Plan</label>
            <select value={autoPayPlanId} onChange={(e) => setAutoPayPlanId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({formatINR(p.priceMonthlyPaise)}/mo)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Customer UPI ID</label>
            <input required placeholder="e.g. 9876543210@ybl" value={autoPayUpi} onChange={(e) => setAutoPayUpi(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          </div>
          {autoPayResult?.shortUrl && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
              <p className="font-bold text-emerald-900">Razorpay AutoPay Link Ready:</p>
              <p className="font-mono break-all text-emerald-800">{autoPayResult.shortUrl}</p>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAutoPayOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">Close</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 text-white font-semibold">Send AutoPay Request</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!upgradeTarget} onClose={() => setUpgradeTarget(null)} title={`Upgrade / Change Plan — ${upgradeTarget?.ownerName || ''}`}>
        <form onSubmit={applyPlanChange} className="space-y-3 text-sm">
          <select value={upgradePlanId} onChange={(e) => setUpgradePlanId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
            {plans.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({formatINR(p.priceMonthlyPaise)}/mo)</option>
            ))}
          </select>
          <input required placeholder="Reason (e.g. Upgraded to ₹399 Unlimited)" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUpgradeTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-orange-600 text-white font-semibold">Apply Plan</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!customSub} onClose={() => setCustomSub(null)} title="Set Custom Expiry Date">
        <form onSubmit={applyCustomExpiry} className="space-y-3 text-sm">
          <input type="date" required value={customDate} onChange={(e) => setCustomDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <input required placeholder="Reason for custom expiry" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCustomSub(null)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Apply</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
