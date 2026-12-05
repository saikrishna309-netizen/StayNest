'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert, CheckCircle2, Play } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface DeletionReq {
  id: string;
  ownerId: string;
  ownerName?: string;
  ownerEmail?: string;
  deletionType: string;
  status: string;
  reason: string;
  retentionExceptions?: string;
  impactSummaryJson?: string;
  requestedByEmail: string;
  approvedByEmail?: string;
  executedAt?: string;
  createdAt: string;
}

export default function DataLifecyclePage() {
  const [requests, setRequests] = useState<DeletionReq[]>([]);
  const [owners, setOwners] = useState<{ id: string; fullName: string; email: string }[]>([]);
  const [ownerId, setOwnerId] = useState('');
  const [impact, setImpact] = useState<Record<string, number | string | boolean> | null>(null);
  const [deletionType, setDeletionType] = useState('ANONYMIZE');
  const [reason, setReason] = useState('');
  const [retention, setRetention] = useState('Retain rent invoices, deposits & GST transactions per statutory law');
  const [adminPassword, setAdminPassword] = useState('');
  const [approveTarget, setApproveTarget] = useState<DeletionReq | null>(null);
  const [approvePassword, setApprovePassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => {
    adminApi<DeletionReq[]>('/data-lifecycle/requests').then(setRequests).catch(() => {});
    adminApi<{ items: { id: string; fullName: string; email: string }[] }>('/owners?size=50')
      .then((r) => {
        setOwners(r.items || []);
        if (r.items?.[0] && !ownerId) setOwnerId(r.items[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const analyzeImpact = async () => {
    if (!ownerId) return;
    const res = await adminApi<Record<string, number | string | boolean>>(`/data-lifecycle/impact/${ownerId}`);
    setImpact(res);
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await adminApi('/data-lifecycle/requests', {
        method: 'POST',
        body: JSON.stringify({ ownerId, deletionType, reason, retentionExceptions: retention, adminPassword }),
      });
      setAdminPassword('');
      setReason('');
      setMsg('Deletion request created (awaiting Super Admin approval).');
      load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Request failed');
    }
  };

  const approveReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setErr('');
    try {
      await adminApi(`/data-lifecycle/requests/${approveTarget.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ adminPassword: approvePassword }),
      });
      setApproveTarget(null);
      setApprovePassword('');
      setMsg('Deletion request approved.');
      load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Approval failed');
    }
  };

  const executeReq = async (id: string) => {
    setErr('');
    try {
      await adminApi(`/data-lifecycle/requests/${id}/execute`, { method: 'POST' });
      setMsg('Data lifecycle action executed idempotently. Financial & legal records preserved.');
      load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Execution failed');
    }
  };

  return (
    <div>
      <PageHeader
        title="Owner Data Lifecycle & Deletion"
        subtitle="Impact analysis, two-person approval, re-authentication & PII anonymization preserving legal/financial records"
      />
      {msg && <AlertBanner type="success" message={msg} />}
      {err && <AlertBanner type="error" message={err} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" /> Impact Analysis & Request
          </h3>
          <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
            {owners.map((o) => (
              <option key={o.id} value={o.id}>{o.fullName} ({o.email})</option>
            ))}
          </select>
          <button type="button" onClick={analyzeImpact} className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-xs">
            Analyze Associated Records
          </button>
          {impact && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
              <p>Properties: <strong>{String(impact.properties)}</strong> • Rooms: <strong>{String(impact.rooms)}</strong> • Beds: <strong>{String(impact.beds)}</strong></p>
              <p>Tenants: <strong>{String(impact.tenants)}</strong> • Rent Invoices: <strong>{String(impact.rentInvoices)}</strong></p>
              <p>Subscriptions: <strong>{String(impact.subscriptions)}</strong> • Txns: <strong>{String(impact.subscriptionTransactions)}</strong> • Tickets: <strong>{String(impact.supportTickets)}</strong></p>
            </div>
          )}

          <form onSubmit={submitRequest} className="space-y-2.5 pt-2 border-t border-slate-100">
            <select value={deletionType} onChange={(e) => setDeletionType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
              <option value="DEACTIVATE">Deactivate Account</option>
              <option value="SOFT_DELETE">Soft Delete & Suspend Properties</option>
              <option value="ANONYMIZE">Anonymize PII (Preserve Legal/Financial)</option>
            </select>
            <input required placeholder="Reason for lifecycle action" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            <input placeholder="Retention exceptions" value={retention} onChange={(e) => setRetention(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs" />
            <input required type="password" placeholder="Re-enter your Admin Password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-rose-200" />
            <button type="submit" className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">
              Submit Deletion Request
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-bold text-slate-900 mb-4">Deletion & Anonymization Queue</h3>
          <div className="divide-y divide-slate-100 text-sm">
            {requests.map((r) => (
              <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{r.ownerName || r.ownerId} — <span className="font-mono text-xs text-rose-700">{r.deletionType}</span></p>
                  <p className="text-xs text-slate-600">{r.reason}</p>
                  <p className="text-xs text-slate-400">Requested by {r.requestedByEmail} • {formatDateTime(r.createdAt)}</p>
                  {r.approvedByEmail && <p className="text-xs text-emerald-700">Approved by {r.approvedByEmail}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  {r.status === 'PENDING_APPROVAL' && (
                    <button onClick={() => setApproveTarget(r)} className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {r.status === 'APPROVED' && (
                    <button onClick={() => executeReq(r.id)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                      <Play className="w-3.5 h-3.5" /> Execute
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={!!approveTarget} onClose={() => setApproveTarget(null)} title="Two-Person Approval & Re-Authentication">
        <form onSubmit={approveReq} className="space-y-3 text-sm">
          <p className="text-slate-600">Confirm approval for <strong>{approveTarget?.deletionType}</strong> on <strong>{approveTarget?.ownerName}</strong>.</p>
          <input required type="password" placeholder="Re-enter Super Admin Password" value={approvePassword} onChange={(e) => setApprovePassword(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setApproveTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Approve Request</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
