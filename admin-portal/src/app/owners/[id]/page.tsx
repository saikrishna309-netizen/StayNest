'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Eye, Download, KeyRound, LogOut, AlertTriangle, Building2, BedDouble, Users, Ticket } from 'lucide-react';
import { adminApi, formatDate, formatDateTime, formatINR } from '@/lib/api';
import { AlertBanner, ConfirmDialog, KpiCard, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface OwnerDetailResponse {
  owner: Record<string, string>;
  properties: Record<string, string | number | boolean>[];
  activeTenantCount: number;
  subscriptions: Record<string, string | number>[];
  payments: Record<string, string | number>[];
  tickets: Record<string, string>[];
  notes: { id: string; adminName: string; note: string; createdAt: string }[];
  activityLogs: { id: string; action: string; adminEmail: string; beforeState?: string; afterState?: string; createdAt: string }[];
  recentErrors?: { id: string; level: string; module: string; endpoint?: string; message: string; createdAt: string }[];
  engagement?: {
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    occupancyPct: number;
    outstandingTickets: number;
    engagementLevel: string;
  };
  activeSupportSession?: { expiresAt: string; reason: string; adminEmail: string } | null;
}

const TABS = [
  'Overview',
  'Properties',
  'Subscription',
  'Payments',
  'Activity History',
  'Support Tickets',
  'Internal Notes',
  'Recent Errors',
] as const;

export default function OwnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [data, setData] = useState<OwnerDetailResponse | null>(null);
  const [plans, setPlans] = useState<{ id: string; name: string; priceMonthlyPaise: number }[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [assignDays, setAssignDays] = useState('30');
  const [isComp, setIsComp] = useState(true);
  const [compReason, setCompReason] = useState('Super Admin complimentary grant');
  const [upiId, setUpiId] = useState('');
  const [sendingAutoPay, setSendingAutoPay] = useState(false);
  const [autoPayResult, setAutoPayResult] = useState<{ shortUrl?: string; upiId?: string } | null>(null);
  const [noteText, setNoteText] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState<null | { status: string; label: string }>(null);
  const [kycModal, setKycModal] = useState<{
    documentMaskedNumber?: string;
    aadhaarFrontImage?: string;
    aadhaarBackImage?: string;
    kycStatus?: string;
  } | null>(null);
  const [propTenantsModal, setPropTenantsModal] = useState<{
    name: string;
    tenants: { id: string; fullName: string; phone: string; roomNumber?: string; bedLabel?: string; monthlyRentPaise?: number; maskedIdProof: string; stayStatus?: string }[];
  } | null>(null);

  const openPropertyTenants = async (propId: string, propName: string) => {
    try {
      const detail = await adminApi<{ tenants?: { id: string; fullName: string; phone: string; roomNumber?: string; bedLabel?: string; monthlyRentPaise?: number; maskedIdProof: string; stayStatus?: string }[] }>(`/properties/${propId}`);
      setPropTenantsModal({ name: propName, tenants: detail.tenants || [] });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load property tenants');
    }
  };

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
      await adminApi(`/owners/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMsg(`Owner account updated to ${status}`);
      setConfirmAction(null);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleRevokeSessions = async () => {
    await adminApi(`/owners/${id}/revoke-sessions`, { method: 'POST' });
    setMsg('Owner sessions revoked and invalidated.');
    load();
  };

  const handleResetPassword = async () => {
    await adminApi(`/owners/${id}/reset-password`, { method: 'POST' });
    setMsg('Password reset token generated and audited.');
    load();
  };

  const handleExportOwner = async () => {
    const snapshot = await adminApi(`/owners/${id}/export`);
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `owner-360-${id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Owner 360 data exported and logged.');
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
          isComplimentary: isComp,
          complimentaryReason: compReason,
        }),
      });
      setMsg('Subscription plan assigned and recorded in adjustment ledger.');
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assign plan');
    }
  };

  const handleSendAutoPay = async () => {
    setError('');
    if (!upiId.trim() || !upiId.includes('@')) {
      setError('Please enter a valid owner UPI ID (e.g. owner@okaxis)');
      return;
    }
    setSendingAutoPay(true);
    try {
      const res = await adminApi<{ shortUrl?: string; upiId?: string }>('/subscriptions/send-autopay', {
        method: 'POST',
        body: JSON.stringify({
          ownerId: id,
          planId: selectedPlanId,
          upiId: upiId.trim(),
        }),
      });
      setAutoPayResult(res);
      setMsg(`Razorpay UPI AutoPay request sent to ${upiId.trim()}.`);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send UPI AutoPay request');
    } finally {
      setSendingAutoPay(false);
    }
  };

  const handleExtendSub = async (subId: string, days: number) => {
    await adminApi(`/subscriptions/${subId}/extend`, {
      method: 'PATCH',
      body: JSON.stringify({ days, reason: `Manual +${days}d extension from Owner 360` }),
    });
    setMsg(`Subscription extended by ${days} days.`);
    load();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await adminApi(`/owners/${id}/notes`, { method: 'POST', body: JSON.stringify({ note: noteText }) });
    setNoteText('');
    setMsg('Internal note saved.');
    load();
  };

  const handleSupportAccess = async () => {
    await adminApi(`/owners/${id}/support-access`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Super Admin audited read-only inspection' }),
    });
    setMsg('30-minute Read-Only Support Access session started & logged.');
    load();
  };

  const owner = data?.owner;
  const eng = data?.engagement;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <Link href="/owners" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Owners
        </Link>
        <Link href="/data-lifecycle" className="text-xs font-semibold text-rose-700 hover:underline">
          Data Lifecycle & Deletion →
        </Link>
      </div>

      <PageHeader
        title={`Owner 360°: ${owner?.fullName || 'Loading...'}`}
        subtitle={`${owner?.email || ''} • ${owner?.phone || ''} • Joined ${formatDate(owner?.createdAt)}`}
        actions={
          owner && (
            <>
              <button onClick={handleSupportAccess} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold">
                <Eye className="w-3.5 h-3.5" /> 30m Support Access
              </button>
              <button onClick={handleExportOwner} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold">
                <Download className="w-3.5 h-3.5" /> Export Data
              </button>
              <button onClick={handleRevokeSessions} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold">
                <LogOut className="w-3.5 h-3.5" /> Revoke Sessions
              </button>
              <button onClick={handleResetPassword} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold">
                <KeyRound className="w-3.5 h-3.5" /> Reset Password
              </button>
              {owner.status !== 'ACTIVE' && (
                <button onClick={() => setConfirmAction({ status: 'ACTIVE', label: 'Activate / Unblock Owner' })} className="px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold">
                  Activate
                </button>
              )}
              {owner.status !== 'SUSPENDED' && (
                <button onClick={() => setConfirmAction({ status: 'SUSPENDED', label: 'Suspend Owner Account' })} className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                  Suspend
                </button>
              )}
            </>
          )
        }
      />

      {data?.activeSupportSession && (
        <AlertBanner
          type="info"
          message={`TIMED READ-ONLY SUPPORT SESSION ACTIVE (expires ${formatDateTime(data.activeSupportSession.expiresAt)}) — Audited for ${data.activeSupportSession.adminEmail}`}
        />
      )}
      {msg && <AlertBanner type="success" message={msg} />}
      {error && <AlertBanner type="error" message={error} />}

      {/* Owner 360 KPI Strip */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <KpiCard label="Properties & Rooms" value={data.properties.length} sub={`${eng?.totalRooms ?? 0} rooms • Engagement: ${eng?.engagementLevel ?? 'LOW'}`} icon={Building2} accent="emerald" />
          <KpiCard label="Bed Occupancy" value={`${eng?.occupiedBeds ?? 0} / ${eng?.totalBeds ?? 0}`} sub={`${eng?.occupancyPct ?? 0}% occupied`} icon={BedDouble} accent="blue" />
          <KpiCard label="Active Tenants" value={data.activeTenantCount} sub="Currently residing" icon={Users} accent="emerald" />
          <KpiCard label="Open Tickets & Errors" value={eng?.outstandingTickets ?? 0} sub={`${data.recentErrors?.length ?? 0} recent API errors`} icon={Ticket} accent="amber" />
        </div>
      )}

      {/* Tabs */}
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
            <h3 className="font-bold text-slate-900">Account & KYC Statuses</h3>
            <p><span className="text-slate-500">Account Status:</span> <StatusBadge status={owner?.status} /></p>
            <p><span className="text-slate-500">KYC Status:</span> <StatusBadge status={owner?.kycStatus === 'VERIFIED' ? 'APPROVED' : (owner?.kycStatus || 'PENDING')} /></p>
            <p><span className="text-slate-500">Business:</span> {owner?.businessName || '—'}</p>
            <p><span className="text-slate-500">PAN (Masked):</span> <span className="font-mono">{owner?.panMasked || '—'}</span></p>
            <p><span className="text-slate-500">GSTIN:</span> <span className="font-mono">{owner?.gstNumber || '—'}</span></p>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const doc = await adminApi<{
                      documentMaskedNumber?: string;
                      aadhaarFrontImage?: string;
                      aadhaarBackImage?: string;
                      kycStatus?: string;
                    }>(`/kyc/${id}/document-preview?reason=Owner+360+Review`);
                    setKycModal(doc);
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : 'Owner has not submitted Aadhaar KYC yet.');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
              >
                View Aadhaar &amp; Review KYC
              </button>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-sm">
            <h3 className="font-bold text-slate-900">Subscription Snapshot</h3>
            {data.subscriptions[0] ? (
              <>
                <p><span className="text-slate-500">Plan:</span> <strong>{String(data.subscriptions[0].planName)}</strong></p>
                <p><span className="text-slate-500">Status:</span> <StatusBadge status={String(data.subscriptions[0].status)} /></p>
                <p><span className="text-slate-500">Expiry:</span> {String(data.subscriptions[0].endDate)}</p>
              </>
            ) : (
              <p className="text-slate-400">No subscription assigned.</p>
            )}
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2.5 text-sm">
            <h3 className="font-bold text-slate-900">Engagement & Health</h3>
            <p><span className="text-slate-500">Engagement:</span> <StatusBadge status={eng?.engagementLevel === 'HIGH' ? 'ACTIVE' : 'PENDING'} /></p>
            <p><span className="text-slate-500">Last Updated:</span> {formatDateTime(owner?.updatedAt)}</p>
            <p><span className="text-slate-500">Recent Errors:</span> <strong>{data.recentErrors?.length ?? 0}</strong></p>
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
                <th className="py-3 px-4 text-right">Tenants</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.properties.map((p) => (
                <tr key={String(p.id)} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">{String(p.name)}</td>
                  <td className="py-3 px-4">{String(p.propertyType)}</td>
                  <td className="py-3 px-4">{String(p.roomCount)} rooms / {String(p.bedCount)} beds</td>
                  <td className="py-3 px-4">{String(p.occupiedBeds)}</td>
                  <td className="py-3 px-4"><StatusBadge status={String(p.approvalStatus)} /></td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => openPropertyTenants(String(p.id), String(p.name))}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                    >
                      View Tenants
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === 'Subscription' && (
        <div className="space-y-6">
          <form onSubmit={handleAssignPlan} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Assign Plan</label>
                <select value={selectedPlanId} onChange={(e) => setSelectedPlanId(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({formatINR(p.priceMonthlyPaise)}/mo)</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Days</label>
                <input type="number" value={assignDays} onChange={(e) => setAssignDays(e.target.value)} className="w-24 px-3 py-2 rounded-lg border border-slate-200 text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-2">
                <input type="checkbox" checked={isComp} onChange={(e) => setIsComp(e.target.checked)} />
                Complimentary Entitlement
              </label>
              {isComp && (
                <input value={compReason} onChange={(e) => setCompReason(e.target.value)} placeholder="Complimentary reason" className="px-3 py-2 rounded-lg border border-slate-200 text-sm flex-1 min-w-44" />
              )}
              <button type="submit" className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold hover:bg-emerald-800">Assign Plan</button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-56">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Owner UPI ID (Razorpay AutoPay Request)</label>
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. ownername@okaxis"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={sendingAutoPay}
                onClick={handleSendAutoPay}
                className="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-semibold hover:bg-orange-700 disabled:opacity-50"
              >
                {sendingAutoPay ? 'Sending AutoPay...' : 'Send UPI AutoPay Request'}
              </button>
            </div>

            {autoPayResult?.shortUrl && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <div className="font-semibold">Razorpay UPI AutoPay Mandate Link ({autoPayResult.upiId}):</div>
                <a href={autoPayResult.shortUrl} target="_blank" rel="noreferrer" className="underline break-all font-mono">
                  {autoPayResult.shortUrl}
                </a>
              </div>
            )}
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Start → End</th>
                  <th className="py-3 px-4 text-right">Extend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.subscriptions.map((s) => (
                  <tr key={String(s.id)}>
                    <td className="py-3 px-4 font-semibold">{String(s.planName)}</td>
                    <td className="py-3 px-4"><StatusBadge status={String(s.status)} /></td>
                    <td className="py-3 px-4">{String(s.startDate)} → {String(s.endDate)}</td>
                    <td className="py-3 px-4 text-right space-x-1">
                      {[7, 15, 30, 90].map((d) => (
                        <button key={d} onClick={() => handleExtendSub(String(s.id), d)} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100">
                          +{d}d
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {data && tab === 'Payments' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {data.payments.length === 0 && <p className="text-slate-400">No subscription transactions.</p>}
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

      {data && tab === 'Activity History' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {data.activityLogs.length === 0 && <p className="text-slate-400">No admin activity recorded.</p>}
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
          {data.tickets.length === 0 && <p className="text-slate-400">No support tickets.</p>}
          {data.tickets.map((t) => (
            <div key={t.id} className="py-3 flex justify-between">
              <div>
                <p className="font-semibold">{t.ticketNumber} — {t.subject}</p>
                <p className="text-xs text-slate-500">{t.category} • {t.priority}</p>
              </div>
              <StatusBadge status={t.status} />
            </div>
          ))}
        </div>
      )}

      {data && tab === 'Internal Notes' && (
        <div className="space-y-4">
          <form onSubmit={handleAddNote} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <textarea rows={3} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add internal admin note..." className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
            <button type="submit" className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">Save Note</button>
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

      {data && tab === 'Recent Errors' && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {(!data.recentErrors || data.recentErrors.length === 0) && (
            <p className="text-emerald-700 font-medium">No recent errors logged for this owner.</p>
          )}
          {(data.recentErrors || []).map((e) => (
            <div key={e.id} className="py-3 flex justify-between items-start gap-3">
              <div>
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> {e.module} • {e.endpoint || 'core'}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{e.message}</p>
              </div>
              <span className="text-xs text-slate-400">{formatDateTime(e.createdAt)}</span>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!propTenantsModal} onClose={() => setPropTenantsModal(null)} title={`Tenants in ${propTenantsModal?.name || ''}`} maxWidth="max-w-2xl">
        {propTenantsModal && (
          <div className="divide-y divide-slate-100 text-sm max-h-96 overflow-y-auto">
            {propTenantsModal.tenants.length === 0 ? (
              <p className="text-slate-400 py-4">No tenants allocated to this property yet.</p>
            ) : (
              propTenantsModal.tenants.map((t) => (
                <div key={t.id} className="py-3 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{t.fullName} <span className="text-xs font-normal text-slate-500">• {t.phone}</span></p>
                    <p className="text-xs text-slate-500">
                      Unit {t.roomNumber || '—'} {t.bedLabel ? `(${t.bedLabel})` : ''} • Rent {t.monthlyRentPaise ? formatINR(t.monthlyRentPaise) : '—'} • KYC: <span className="font-mono">{t.maskedIdProof}</span>
                    </p>
                  </div>
                  <StatusBadge status={t.stayStatus || 'ACTIVE'} />
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      <Modal open={!!kycModal} onClose={() => setKycModal(null)} title={`Aadhaar KYC Review: ${owner?.fullName || 'Owner'}`}>
        {kycModal && (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-slate-600">
              Aadhaar (Masked): <span className="font-mono font-bold text-slate-900">{kycModal.documentMaskedNumber || '—'}</span> • Status: <strong>{kycModal.kycStatus === 'VERIFIED' ? 'APPROVED' : kycModal.kycStatus}</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Aadhaar Front Side</p>
                {kycModal.aadhaarFrontImage ? (
                  <img src={kycModal.aadhaarFrontImage} alt="Aadhaar Front" className="w-full h-44 object-contain rounded-lg border border-slate-200 bg-slate-50" />
                ) : (
                  <p className="text-xs text-slate-400">No front image uploaded.</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Aadhaar Back Side</p>
                {kycModal.aadhaarBackImage ? (
                  <img src={kycModal.aadhaarBackImage} alt="Aadhaar Back" className="w-full h-44 object-contain rounded-lg border border-slate-200 bg-slate-50" />
                ) : (
                  <p className="text-xs text-slate-400">No back image uploaded.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await adminApi(`/kyc/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED', reason: 'Rejected from Owner Management' }) });
                  setKycModal(null);
                  setMsg('Owner KYC rejected.');
                  load();
                }}
                className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Reject KYC
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminApi(`/kyc/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'VERIFIED' }) });
                  setKycModal(null);
                  setMsg('Owner KYC approved!');
                  load();
                }}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
              >
                Approve KYC
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => confirmAction && handleStatusChange(confirmAction.status)}
        title={confirmAction?.label || 'Confirm Action'}
        message={`Change this owner's status to ${confirmAction?.status}? Logged in immutable audit logs.`}
        danger={confirmAction?.status === 'SUSPENDED'}
      />
    </div>
  );
}
