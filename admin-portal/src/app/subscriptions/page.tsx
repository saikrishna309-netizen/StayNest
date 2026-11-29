'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, formatINR } from '@/lib/api';
import { AlertBanner, PageHeader, StatusBadge } from '@/components/ui/Primitives';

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
}

export default function SubscriptionsPage() {
  const [status, setStatus] = useState('ALL');
  const [items, setItems] = useState<SubRow[]>([]);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await adminApi<SubRow[]>(`/subscriptions?status=${status}`);
    setItems(res);
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const extendSub = async (id: string) => {
    await adminApi(`/subscriptions/${id}/extend`, { method: 'PATCH', body: JSON.stringify({ days: 30 }) });
    setMsg('Subscription extended by 30 days.');
    load();
  };

  const setSubStatus = async (id: string, nextStatus: string) => {
    await adminApi(`/subscriptions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
    setMsg(`Subscription status changed to ${nextStatus}.`);
    load();
  };

  return (
    <div>
      <PageHeader
        title="Owner Subscriptions"
        subtitle="Manage active, trial, paused, expired & cancelled owner subscriptions"
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium">
            <option value="ALL">All Subscriptions</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="PAUSED">Paused</option>
            <option value="EXPIRED">Expired</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        }
      />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Owner</th>
              <th className="py-3 px-4">Plan</th>
              <th className="py-3 px-4">Period</th>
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
                <td className="py-3 px-4 font-medium">{s.planName} ({formatINR(s.priceMonthlyPaise)}/mo)</td>
                <td className="py-3 px-4 text-xs text-slate-600">{s.startDate} → {s.endDate}</td>
                <td className="py-3 px-4"><StatusBadge status={s.status} /></td>
                <td className="py-3 px-4 text-right space-x-1.5">
                  <button onClick={() => extendSub(s.id)} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 text-xs font-semibold">+30d</button>
                  {s.status !== 'ACTIVE' && (
                    <button onClick={() => setSubStatus(s.id, 'ACTIVE')} className="px-2.5 py-1 rounded bg-emerald-800 text-white text-xs font-semibold">Activate</button>
                  )}
                  {s.status === 'ACTIVE' && (
                    <button onClick={() => setSubStatus(s.id, 'PAUSED')} className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 text-xs font-semibold">Pause</button>
                  )}
                  {s.status !== 'CANCELLED' && (
                    <button onClick={() => setSubStatus(s.id, 'CANCELLED')} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold">Cancel</button>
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
