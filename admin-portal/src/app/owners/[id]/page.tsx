'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ShieldAlert, Eye } from 'lucide-react';
import { adminApi, formatDate, formatDateTime, formatINR } from '@/lib/api';
import { AlertBanner, ConfirmDialog, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface OwnerDetailResponse {
  owner: Record<string, string>;
  properties: Record<string, string | number | boolean>[];
  activeTenantCount: number;
  subscriptions: Record<string, string | number>[];
  payments: Record<string, string | number>[];
  tickets: Record<string, string>[];
  notes: { id: string; adminName: string; note: string; createdAt: string }[];
  activityLogs: { id: string; action: string; adminEmail: string; beforeState?: string; afterState?: string; createdAt: string }[];
}

const TABS = [
  'Overview',
  'Properties',
  'Subscription',
  'Payments',
  'Activity History',
  'Support Tickets',
  'Internal Notes',
] as const;

export default function OwnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [data, setData] = useState<OwnerDetailResponse | null>(null);
  const [plans, setPlans] = useState<{ id: string; name: string; priceMonthlyPaise: number }[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [assignDays, setAssignDays] = useState('30');
  const [noteText, setNoteText] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState<null | { status: string; label: string }>(null);
  const [supportModeActive, setSupportModeActive] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, planList] = await Promise.all([
        adminApi<OwnerDetailResponse>(`/owners/${id}`),
        adminApi<{ id: string; name: string; priceMonthlyPaise: number }[]>('/plans'),
      ]);
      setData(detail);
      setPlans(planList);
      if (planList[0] && !selectedPlanId) setSelectedPlanId(planList[0].id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load owner');
    }
  }, [id, selectedPlanId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (status: string) => {
    try {
      await adminApi(`/owners/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setMsg(`Owner account updated to ${status}`);
      setConfirmAction(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleAssignPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi('/subscriptions/assign', {
        method: 'POST',
        body: JSON.stringify({
          ownerId: id,
          planId: selectedPlanId,
          durationDays: Number(assignDays) || 30,
          status: 'ACTIVE',
        }),
      });
      setMsg('Subscription plan assigned and activated.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assign plan');
    }
  };

  const handleExtendSub = async (subId: string) => {
    try {
      await adminApi(`/subscriptions/${subId}/extend`, {
        method: 'PATCH',
        body: JSON.stringify({ days: 30 }),
      });
      setMsg('Subscription extended by 30 days.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Extend failed');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    try {
      await adminApi(`/owners/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteText }),
      });
      setNoteText('');
      setMsg('Internal note saved.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save note');
    }
  };

  const handleSupportAccess = async () => {
    try {
      await adminApi(`/owners/${id}/support-access`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Super Admin audited read-only inspection' }),
      });
      setSupportModeActive(true);
      setMsg('Read-only Support Access session logged in immutable audit trail.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Support access failed');
    }
  };

  const owner = data?.owner;

  return (
    <div>
      <div className="mb-4">
        <Link href="/owners" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Owners
        </Link>
      </div>

      <PageHeader
        title={owner?.fullName || 'Owner Details'}
        subtitle={`${owner?.email || ''} • ${owner?.phone || ''} • Joined ${formatDate(owner?.createdAt)}`}
        actions={
          owner && (
            <>
              <button
                onClick={handleSupportAccess}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <Eye className="w-4 h-4" />
                Read-Only Support Access
              </button>
              {owner.status !== 'ACTIVE' && (
                <button
                  onClick={() => setConfirmAction({ status: 'ACTIVE', label: 'Activate / Unblock Owner' })}
                  className="px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold"
                >
                  Activate / Unblock
                </button>
              )}
              {owner.status !== 'SUSPENDED' && (
                <button
                  onClick={() => setConfirmAction({ status: 'SUSPENDED', label: 'Suspend Owner Account' })}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Suspend Account
                </button>
              )}
            </>
          )
        }
      />

      {supportModeActive && (
        <AlertBanner
          type="info"
          message="READ-ONLY SUPPORT ACCESS ACTIVE — All inspection actions are recorded in Admin Audit Logs."
        />
      )}
      {msg && <AlertBanner type="success" message={msg} />}
      {error && <AlertBanner type="error" message={error} />}

      {/* 7 Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 mb-6 pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === t ? 'bg-emerald-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {data && tab === 'Overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-sm">
            <h3 className="font-bold text-slate-900">Account Summary</h3>
            <p><span className="text-slate-500">Status:</span> <StatusBadge status={owner?.status} /></p>
            <p><span className="text-slate-500">Business:</span> {owner?.businessName || '—'}</p>
            <p><span className="text-slate-500">KYC Status:</span> <StatusBadge status={owner?.kycStatus || 'PENDING'} /></p>
            <p><span className="text-slate-500">PAN (Masked):</span> {owner?.panMasked || '—'}</p>
            <p><span className="text-slate-500">GSTIN:</span> {owner?.gstNumber || '—'}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-sm">
            <h3 className="font-bold text-slate-900">Portfolio Metrics</h3>
            <p><span className="text-slate-500">Properties:</span> <strong>{data.properties.length}</strong></p>
            <p><span className="text-slate-500">Active Tenants:</span> <strong>{data.activeTenantCount}</strong></p>
            <p><span className="text-slate-500">Total Beds:</span> <strong>{data.properties.reduce((s, p) => s + Number(p.bedCount || 0), 0)}</strong></p>
            <p><span className="text-slate-500">Occupied Beds:</span> <strong>{data.properties.reduce((s, p) => s + Number(p.occupiedBeds || 0), 0)}</strong></p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-sm">
            <h3 className="font-bold text-slate-900">Current Subscription</h3>
            {data.subscriptions[0] ? (
              <>
                <p><span className="text-slate-500">Plan:</span> <strong>{String(data.subscriptions[0].planName)}</strong></p>
                <p><span className="text-slate-500">Status:</span> <StatusBadge status={String(data.subscriptions[0].status)} /></p>
                <p><span className="text-slate-500">Valid Until:</span> {String(data.subscriptions[0].endDate)}</p>
              </>
            ) : (
              <p className="text-slate-400">No active subscription assigned.</p>
            )}
          </div>
        </div>
      )}

      {data && tab === 'Properties' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Rooms / Beds</th>
                <th className="py-3 px-4">Occupied</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.properties.map((p) => (
                <tr key={String(p.id)}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{String(p.name)}</td>
                  <td className="py-3 px-4">{String(p.propertyType)}</td>
                  <td className="py-3 px-4">{String(p.roomCount)} rooms / {String(p.bedCount)} beds</td>
                  <td className="py-3 px-4">{String(p.occupiedBeds)}</td>
                  <td className="py-3 px-4"><StatusBadge status={String(p.approvalStatus)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'Subscription' && (
        <div className="space-y-6">
          <form onSubmit={handleAssignPlan} className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Assign Subscription Plan</label>
              <select
                value={selectedPlanId}
                onChange={(e) => setSelectedPlanId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({formatINR(p.priceMonthlyPaise)}/mo)</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Duration (Days)</label>
              <input
                type="number"
                value={assignDays}
                onChange={(e) => setAssignDays(e.target.value)}
                className="w-28 px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <button type="submit" className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
              Assign Plan
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Start</th>
                  <th className="py-3 px-4">End</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.subscriptions.map((s) => (
                  <tr key={String(s.id)}>
                    <td className="py-3 px-4 font-semibold">{String(s.planName)}</td>
                    <td className="py-3 px-4"><StatusBadge status={String(s.status)} /></td>
                    <td className="py-3 px-4">{String(s.startDate)}</td>
                    <td className="py-3 px-4">{String(s.endDate)}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleExtendSub(String(s.id))}
                        className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
                      >
                        +30 Days
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'Payments' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          {data.payments.length === 0 ? (
            <p className="text-sm text-slate-400">No subscription transactions for this owner.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-sm">
              {data.payments.map((p) => (
                <div key={String(p.id)} className="py-3 flex justify-between">
                  <div>
                    <p className="font-semibold">{String(p.invoiceNumber || p.gatewayTxnId || p.id)}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(String(p.createdAt))}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{formatINR(Number(p.amountPaise))}</p>
                    <StatusBadge status={String(p.status)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {data && tab === 'Activity History' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {data.activityLogs.length === 0 && <p className="text-slate-400">No admin activity recorded for this owner.</p>}
          {data.activityLogs.map((a) => (
            <div key={a.id} className="py-3 flex justify-between">
              <div>
                <p className="font-semibold text-slate-900">{a.action}</p>
                <p className="text-xs text-slate-500">By {a.adminEmail} • {a.afterState || ''}</p>
              </div>
              <span className="text-xs text-slate-400">{formatDateTime(a.createdAt)}</span>
            </div>
          ))}
        </div>
      )}

      {data && tab === 'Support Tickets' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {data.tickets.length === 0 && <p className="text-slate-400">No support tickets for this owner.</p>}
          {data.tickets.map((t) => (
            <div key={t.id} className="py-3 flex justify-between">
              <div>
                <p className="font-semibold">{t.ticketNumber} — {t.subject}</p>
                <p className="text-xs text-slate-500">{t.category} • Priority: {t.priority}</p>
              </div>
              <StatusBadge status={t.status} />
            </div>
          ))}
        </div>
      )}

      {data && tab === 'Internal Notes' && (
        <div className="space-y-4">
          <form onSubmit={handleAddNote} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <textarea
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add an internal admin note (never visible to owner)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
            />
            <button type="submit" className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
              Save Internal Note
            </button>
          </form>
          <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
            {data.notes.map((n) => (
              <div key={n.id} className="py-3">
                <p className="text-slate-800">{n.note}</p>
                <p className="text-xs text-slate-400 mt-1">By {n.adminName} • {formatDateTime(n.createdAt)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => confirmAction && handleStatusChange(confirmAction.status)}
        title={confirmAction?.label || 'Confirm Action'}
        message={`Are you sure you want to change this owner's status to ${confirmAction?.status}? This action is logged in the audit trail.`}
        danger={confirmAction?.status === 'SUSPENDED'}
      />
    </div>
  );
}
