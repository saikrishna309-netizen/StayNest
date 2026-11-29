'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, formatDateTime } from '@/lib/api';
import { PageHeader } from '@/components/ui/Primitives';

interface AuditRow {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  beforeState?: string;
  afterState?: string;
  ipAddress?: string;
  createdAt: string;
}

export default function AuditLogsPage() {
  const [action, setAction] = useState('');
  const [items, setItems] = useState<AuditRow[]>([]);

  const load = useCallback(async () => {
    const res = await adminApi<{ items: AuditRow[] }>(`/system/audit-logs?action=${encodeURIComponent(action)}`);
    setItems(res.items || []);
  }, [action]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageHeader title="Immutable Audit Logs" subtitle="Complete administrative action trail with before/after values" />
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5">
        <input
          value={action}
          onChange={(e) => setAction(e.target.value)}
          placeholder="Filter by action (e.g. OWNER_STATUS, KYC, PLAN, FEATURE_FLAG)..."
          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Admin</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Before → After</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((a) => (
              <tr key={a.id}>
                <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(a.createdAt)}</td>
                <td className="py-3 px-4 font-medium">{a.adminEmail}</td>
                <td className="py-3 px-4 font-mono text-xs font-bold text-emerald-800">{a.action}</td>
                <td className="py-3 px-4 text-xs">{a.targetType} ({a.targetId?.slice(0, 8) || '—'})</td>
                <td className="py-3 px-4 text-xs text-slate-600">{a.beforeState || '—'} → {a.afterState || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
