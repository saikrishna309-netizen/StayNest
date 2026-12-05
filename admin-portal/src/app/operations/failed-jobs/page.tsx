'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, EmptyState, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface FailedJobRow {
  id: string;
  jobType: string;
  ownerName?: string;
  entityId?: string;
  idempotencyKey: string;
  errorMessage: string;
  retryCount: number;
  maxRetries: number;
  status: string;
  createdAt: string;
}

export default function FailedJobsPage() {
  const [status, setStatus] = useState('ALL');
  const [jobs, setJobs] = useState<FailedJobRow[]>([]);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const res = await adminApi<FailedJobRow[]>(`/failed-jobs?status=${status}`);
    setJobs(res);
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const retryJob = async (id: string) => {
    await adminApi(`/failed-jobs/${id}/retry`, { method: 'POST' });
    setMsg('Idempotent retry executed safely.');
    load();
  };

  return (
    <div>
      <PageHeader
        title="Failed Operations Manager"
        subtitle="Monitor & idempotently retry rent invoices, electricity billing, WhatsApp, webhooks & exports"
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm">
            <option value="ALL">All Jobs</option>
            <option value="FAILED">Failed</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        }
      />
      {msg && <AlertBanner type="success" message={msg} />}

      {jobs.length === 0 ? (
        <EmptyState title="No failed background operations" description="All invoices, WhatsApp notifications, webhooks & exports are healthy." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Job Type</th>
                <th className="py-3 px-4">Owner / Entity</th>
                <th className="py-3 px-4">Error Details</th>
                <th className="py-3 px-4">Retries</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Safe Retry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="py-3 px-4 font-mono text-xs font-bold">{j.jobType}</td>
                  <td className="py-3 px-4 text-xs">{j.ownerName || j.entityId || '—'}</td>
                  <td className="py-3 px-4 text-xs text-rose-700">{j.errorMessage}</td>
                  <td className="py-3 px-4 text-xs">{j.retryCount}/{j.maxRetries}</td>
                  <td className="py-3 px-4"><StatusBadge status={j.status} /></td>
                  <td className="py-3 px-4 text-right">
                    {j.status !== 'RESOLVED' && (
                      <button onClick={() => retryJob(j.id)} className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5" /> Retry
                      </button>
                    )}
                    <p className="text-[10px] text-slate-400 mt-1">{formatDateTime(j.createdAt)}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
