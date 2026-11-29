'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, formatDateTime } from '@/lib/api';
import { EmptyState, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface LogRow {
  id: string;
  level: string;
  module: string;
  endpoint?: string;
  statusCode?: number;
  responseTimeMs?: number;
  message: string;
  createdAt: string;
}

export default function LogsPage() {
  const [level, setLevel] = useState('ALL');
  const [moduleFilter, setModuleFilter] = useState('');
  const [endpointFilter, setEndpointFilter] = useState('');
  const [logs, setLogs] = useState<LogRow[]>([]);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ level, module: moduleFilter, endpoint: endpointFilter });
    const res = await adminApi<LogRow[]>(`/system/logs?${qs.toString()}`);
    setLogs(res);
  }, [level, moduleFilter, endpointFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageHeader title="Application Logs" subtitle="Filter sanitized API, module, and exception logs" />
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-wrap gap-3">
        <select value={level} onChange={(e) => setLevel(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
          <option value="ALL">All Levels</option>
          <option value="INFO">INFO</option>
          <option value="WARN">WARN</option>
          <option value="ERROR">ERROR</option>
        </select>
        <input placeholder="Filter module..." value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm" />
        <input placeholder="Filter endpoint..." value={endpointFilter} onChange={(e) => setEndpointFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm flex-1" />
      </div>

      {logs.length === 0 ? (
        <EmptyState title="No application logs match filters" description="System is running cleanly with zero matching error/warning logs." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Level</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">Message</th>
                <th className="py-3 px-4">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 px-4"><StatusBadge status={l.level} /></td>
                  <td className="py-3 px-4 font-semibold">{l.module}</td>
                  <td className="py-3 px-4 font-mono text-xs">{l.endpoint || '—'}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{l.message}</td>
                  <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
