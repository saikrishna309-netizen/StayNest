'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, EmptyState, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface AlertRow {
  id: string;
  alertType: string;
  severity: string;
  title: string;
  message: string;
  ownerId?: string;
  ownerName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  ownerStatus?: string;
  status: string;
  resolvedBy?: string;
  createdAt: string;
}

export default function AlertsCenterPage() {
  const [status, setStatus] = useState('ALL');
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [msg, setMsg] = useState('');
  const [kycPreview, setKycPreview] = useState<{
    alertId: string;
    ownerId: string;
    ownerName?: string;
    documentMaskedNumber?: string;
    aadhaarFrontImage?: string;
    aadhaarBackImage?: string;
    kycStatus?: string;
  } | null>(null);

  const load = useCallback(async () => {
    const res = await adminApi<AlertRow[]>(`/alerts?status=${status}`);
    setAlerts(res);
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const scanNow = async () => {
    const res = await adminApi<{ newAlertsCreated: number }>('/alerts/scan', { method: 'POST' });
    setMsg(`Platform scan complete. ${res.newAlertsCreated} new alerts created.`);
    load();
  };

  const updateAlert = async (id: string, nextStatus: string) => {
    await adminApi(`/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
    setMsg(`Alert marked as ${nextStatus}.`);
    load();
  };

  const handleOwnerDecision = async (alertId: string, ownerId: string, nextOwnerStatus: 'ACTIVE' | 'SUSPENDED') => {
    await adminApi(`/owners/${ownerId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextOwnerStatus }),
    });
    await adminApi(`/alerts/${alertId}`, { method: 'PATCH', body: JSON.stringify({ status: 'RESOLVED' }) });
    setMsg(nextOwnerStatus === 'ACTIVE' ? 'Owner approved and alert resolved.' : 'Owner rejected & disabled, and alert resolved.');
    load();
  };

  const openKycPreview = async (alertId: string, ownerId: string) => {
    const doc = await adminApi<{
      ownerId: string;
      ownerName?: string;
      documentMaskedNumber?: string;
      aadhaarFrontImage?: string;
      aadhaarBackImage?: string;
      kycStatus?: string;
    }>(`/kyc/${ownerId}/document-preview?reason=Alert+Center+Review`);
    setKycPreview({ ...doc, alertId });
  };

  const handleKycDecision = async (alertId: string, ownerId: string, nextKycStatus: 'VERIFIED' | 'REJECTED') => {
    await adminApi(`/kyc/${ownerId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: nextKycStatus,
        reason: nextKycStatus === 'REJECTED' ? 'Rejected from Alerts Center' : '',
      }),
    });
    setKycPreview(null);
    setMsg(nextKycStatus === 'VERIFIED' ? 'Owner KYC approved! Owner Management updated.' : 'Owner KYC rejected.');
    load();
  };

  return (
    <div>
      <PageHeader
        title="Platform Alerts Center"
        subtitle="Monitor failed payments, subscription expiry, KYC pending, API errors & security anomalies"
        actions={
          <>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm">
              <option value="ALL">All Alerts</option>
              <option value="OPEN">Open</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="ESCALATED">Escalated</option>
              <option value="RESOLVED">Resolved</option>
            </select>
            <button onClick={scanNow} className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
              <RefreshCw className="w-4 h-4" /> Scan Platform
            </button>
          </>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      {alerts.length === 0 ? (
        <EmptyState title="No active platform alerts" description="Click 'Scan Platform' to check live database health, KYC queue, payments & expiring subscriptions." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
          {alerts.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <StatusBadge status={a.severity === 'HIGH' ? 'ERROR' : 'WARN'} />
                  <StatusBadge status={a.status} />
                  <span className="font-mono text-xs text-slate-500">{a.alertType}</span>
                </div>
                <p className="font-bold text-slate-900 text-sm">{a.title}</p>
                <p className="text-xs text-slate-600">{a.message}</p>
                {a.ownerId && (
                  <p className="text-xs text-orange-800 font-medium mt-1">
                    Owner: {a.ownerName || 'Owner'} • {a.ownerPhone || '—'} • {a.ownerEmail || '—'} ({a.ownerStatus || 'ACTIVE'})
                  </p>
                )}
                <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(a.createdAt)}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {a.ownerId && a.alertType === 'NEW_OWNER_KYC' && (
                  <>
                    <button onClick={() => openKycPreview(a.id, a.ownerId!)} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold">
                      View Aadhaar
                    </button>
                    {a.status !== 'RESOLVED' && (
                      <>
                        <button onClick={() => handleKycDecision(a.id, a.ownerId!, 'VERIFIED')} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                          Approve KYC
                        </button>
                        <button onClick={() => handleKycDecision(a.id, a.ownerId!, 'REJECTED')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                          Reject KYC
                        </button>
                      </>
                    )}
                  </>
                )}
                {a.ownerId && a.alertType !== 'NEW_OWNER_KYC' && a.status !== 'RESOLVED' && (
                  <>
                    <button onClick={() => handleOwnerDecision(a.id, a.ownerId!, 'ACTIVE')} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                      Approve Owner
                    </button>
                    <button onClick={() => handleOwnerDecision(a.id, a.ownerId!, 'SUSPENDED')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                      Reject &amp; Disable
                    </button>
                  </>
                )}
                {a.status === 'OPEN' && (
                  <button onClick={() => updateAlert(a.id, 'ACKNOWLEDGED')} className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold">Acknowledge</button>
                )}
                {a.status !== 'ESCALATED' && a.status !== 'RESOLVED' && (
                  <button onClick={() => updateAlert(a.id, 'ESCALATED')} className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-semibold">Escalate</button>
                )}
                {a.status !== 'RESOLVED' && (
                  <button onClick={() => updateAlert(a.id, 'RESOLVED')} className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold">Resolve</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!kycPreview} onClose={() => setKycPreview(null)} title={`Aadhaar KYC Review: ${kycPreview?.ownerName || 'Owner'}`}>
        {kycPreview && (
          <div className="space-y-3 text-sm">
            <p className="text-xs text-slate-600">
              Aadhaar (Masked): <span className="font-mono font-bold text-slate-900">{kycPreview.documentMaskedNumber || '—'}</span> • Status: <strong>{kycPreview.kycStatus}</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Aadhaar Front Side</p>
                {kycPreview.aadhaarFrontImage ? (
                  <img src={kycPreview.aadhaarFrontImage} alt="Aadhaar Front" className="w-full h-44 object-contain rounded-lg border border-slate-200 bg-slate-50" />
                ) : (
                  <p className="text-xs text-slate-400">No front image uploaded.</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-600 mb-1">Aadhaar Back Side</p>
                {kycPreview.aadhaarBackImage ? (
                  <img src={kycPreview.aadhaarBackImage} alt="Aadhaar Back" className="w-full h-44 object-contain rounded-lg border border-slate-200 bg-slate-50" />
                ) : (
                  <p className="text-xs text-slate-400">No back image uploaded.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => handleKycDecision(kycPreview.alertId, kycPreview.ownerId, 'REJECTED')} className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">
                Reject KYC
              </button>
              <button onClick={() => handleKycDecision(kycPreview.alertId, kycPreview.ownerId, 'VERIFIED')} className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                Approve KYC
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
