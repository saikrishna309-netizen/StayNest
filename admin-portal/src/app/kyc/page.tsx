'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye, ArrowUpRight } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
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
  kycEscalated?: boolean;
  rejectionReason?: string;
  documentMaskedNumber?: string;
}

interface AccessLog {
  id: string;
  ownerName: string;
  adminEmail: string;
  action: string;
  reason: string;
  createdAt: string;
}

export default function KycPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [items, setItems] = useState<KycRow[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLog[]>([]);
  const [previewDoc, setPreviewDoc] = useState<Record<string, string> | null>(null);
  const [rejectTarget, setRejectTarget] = useState<KycRow | null>(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [res, logs] = await Promise.all([
      adminApi<KycRow[]>(`/kyc?status=${statusFilter}`),
      adminApi<AccessLog[]>('/kyc/access-logs'),
    ]);
    setItems(res);
    setAccessLogs(logs);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleReview = async (ownerId: string, status: 'VERIFIED' | 'REJECTED', rejReason = '') => {
    await adminApi(`/kyc/${ownerId}`, { method: 'PATCH', body: JSON.stringify({ status, reason: rejReason }) });
    setMsg(`Owner KYC marked as ${status}.`);
    setRejectTarget(null);
    setReason('');
    load();
  };

  const handleEscalate = async (ownerId: string) => {
    await adminApi(`/kyc/${ownerId}/escalate`, { method: 'POST', body: JSON.stringify({ reason: 'Escalated to Senior Admin' }) });
    setMsg('KYC escalated to Senior Admin.');
    load();
  };

  const handlePreview = async (ownerId: string) => {
    const doc = await adminApi<Record<string, string>>(`/kyc/${ownerId}/document-preview?reason=Admin+KYC+Inspection`);
    setPreviewDoc(doc);
    load();
  };

  return (
    <div>
      <PageHeader
        title="KYC & Verification Center"
        subtitle="UIDAI-compliant masked document review, escalation & audited document access logs"
        actions={
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium">
            <option value="ALL">All Requests</option>
            <option value="PENDING">Pending Queue</option>
            <option value="ESCALATED">Escalated Queue</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </select>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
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
                <td className="py-3 px-4 space-x-1">
                  <StatusBadge status={k.kycStatus} />
                  {k.kycEscalated && <StatusBadge status="WARN" />}
                  {k.rejectionReason && <p className="text-xs text-rose-600 mt-1">{k.rejectionReason}</p>}
                </td>
                <td className="py-3 px-4 text-right space-x-1.5">
                  <button onClick={() => handlePreview(k.ownerId)} className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                    <Eye className="w-3.5 h-3.5 inline mr-1" />Preview
                  </button>
                  <button onClick={() => handleEscalate(k.ownerId)} className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold">
                    <ArrowUpRight className="w-3.5 h-3.5 inline mr-1" />Escalate
                  </button>
                  <button onClick={() => handleReview(k.ownerId, 'VERIFIED')} className="px-2.5 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold">Approve</button>
                  <button onClick={() => setRejectTarget(k)} className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">Reject</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Audited KYC Document Access Logs</h3>
        <div className="divide-y divide-slate-100 text-xs">
          {accessLogs.map((l) => (
            <div key={l.id} className="py-2.5 flex justify-between">
              <span><strong>{l.adminEmail}</strong> accessed <strong>{l.ownerName}</strong> ({l.action}) — {l.reason}</span>
              <span className="text-slate-400">{formatDateTime(l.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>

      <Modal open={!!previewDoc} onClose={() => setPreviewDoc(null)} title="Secure Masked KYC Document Preview" maxWidth="max-w-2xl">
        {previewDoc && (
          <div className="space-y-3 text-sm">
            <p><span className="text-slate-500">Owner:</span> <strong>{previewDoc.ownerName}</strong></p>
            <p><span className="text-slate-500">Business:</span> {previewDoc.businessName || '—'}</p>
            <p><span className="text-slate-500">Document Type:</span> {previewDoc.documentType || 'AADHAAR'}</p>
            <p><span className="text-slate-500">Masked Aadhaar / ID:</span> <span className="font-mono">{previewDoc.documentMaskedNumber}</span></p>
            <p><span className="text-slate-500">Masked PAN:</span> <span className="font-mono">{previewDoc.panMasked}</span></p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50">
                <p className="text-xs font-bold text-slate-600 mb-1.5">Aadhaar Front Side</p>
                {previewDoc.aadhaarFrontImage ? (
                  <img src={previewDoc.aadhaarFrontImage} alt="Aadhaar Front" className="w-full h-44 object-contain rounded-lg bg-white" />
                ) : (
                  <p className="text-xs text-slate-400 py-8 text-center">Not uploaded</p>
                )}
              </div>
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50">
                <p className="text-xs font-bold text-slate-600 mb-1.5">Aadhaar Back Side</p>
                {previewDoc.aadhaarBackImage ? (
                  <img src={previewDoc.aadhaarBackImage} alt="Aadhaar Back" className="w-full h-44 object-contain rounded-lg bg-white" />
                ) : (
                  <p className="text-xs text-slate-400 py-8 text-center">Not uploaded</p>
                )}
              </div>
            </div>
            <p className="text-xs text-emerald-700 pt-1">This preview event has been logged to kyc_access_logs.</p>
          </div>
        )}
      </Modal>

      <Modal open={!!rejectTarget} onClose={() => setRejectTarget(null)} title="Reject KYC Verification">
        <div className="space-y-4">
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Rejection reason..." className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm" />
          <div className="flex justify-end gap-2">
            <button onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-sm">Cancel</button>
            <button onClick={() => rejectTarget && handleReview(rejectTarget.ownerId, 'REJECTED', reason)} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold">Confirm Reject</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
