'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface KycRow {
  id: string;
  ownerId: string;
  ownerName: string;
  email: string;
  phone: string;
  businessName?: string;
  panMasked?: string;
  gstNumber?: string;
  kycStatus: string;
  rejectionReason?: string;
  documentMaskedNumber?: string;
}

export default function KycPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [items, setItems] = useState<KycRow[]>([]);
  const [rejectTarget, setRejectTarget] = useState<KycRow | null>(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await adminApi<KycRow[]>(`/kyc?status=${statusFilter}`);
    setItems(res);
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReview = async (ownerId: string, status: 'VERIFIED' | 'REJECTED', rejReason = '') => {
    await adminApi(`/kyc/${ownerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason: rejReason }),
    });
    setMsg(`Owner KYC marked as ${status}. Audit log recorded.`);
    setRejectTarget(null);
    setReason('');
    load();
  };

  return (
    <div>
      <PageHeader
        title="KYC & Verification"
        subtitle="Review masked owner business/property verification documents with full audit logging"
        actions={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium"
          >
            <option value="ALL">All Requests</option>
            <option value="PENDING">Pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </select>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Owner / Business</th>
              <th className="py-3 px-4">Masked PAN / ID</th>
              <th className="py-3 px-4">GSTIN</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((k) => (
              <tr key={k.id}>
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-900">{k.ownerName}</p>
                  <p className="text-xs text-slate-500">{k.businessName || k.email} • {k.phone}</p>
                </td>
                <td className="py-3 px-4 font-mono text-xs">{k.panMasked || k.documentMaskedNumber || 'XXXX-XXXX-****'}</td>
                <td className="py-3 px-4 font-mono text-xs">{k.gstNumber || '—'}</td>
                <td className="py-3 px-4">
                  <StatusBadge status={k.kycStatus} />
                  {k.rejectionReason && <p className="text-xs text-rose-600 mt-1">{k.rejectionReason}</p>}
                </td>
                <td className="py-3 px-4 text-right space-x-2">
                  <button
                    onClick={() => handleReview(k.ownerId, 'VERIFIED')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => setRejectTarget(k)}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={!!rejectTarget} onClose={() => setRejectTarget(null)} title="Reject KYC Verification">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Provide a clear rejection reason for {rejectTarget?.ownerName}:</p>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Blurry business document / PAN mismatch"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Cancel</button>
            <button
              onClick={() => rejectTarget && handleReview(rejectTarget.ownerId, 'REJECTED', reason)}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold"
            >
              Confirm Reject
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
