'use client';

import React, { useEffect, useState } from 'react';
import { Database } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { KpiCard, PageHeader, StatusBadge } from '@/components/ui/Primitives';

export default function BackupsPage() {
  const [health, setHealth] = useState<{
    databaseStatus: string;
    databaseVersion: string;
    databaseLatencyMs: number;
    tableStats: { tableName: string; rowCount: number }[];
  } | null>(null);

  useEffect(() => {
    adminApi('/system/health').then((r) => setHealth(r as never)).catch(() => {});
  }, []);

  return (
    <div>
      <PageHeader title="Database & Backups" subtitle="Live PostgreSQL table metrics, connection health & backup status" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <KpiCard label="PostgreSQL Status" value={health?.databaseStatus || '—'} sub={`Latency ${health?.databaseLatencyMs ?? 0}ms`} icon={Database} accent="emerald" />
        <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-slate-500">Engine Version</p>
            <p className="text-sm font-mono text-slate-800 mt-1">{health?.databaseVersion || 'Connecting...'}</p>
          </div>
          <StatusBadge status={health?.databaseStatus || 'PENDING'} />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">PostgreSQL Table</th>
              <th className="py-3 px-4 text-right">Estimated Live Rows</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(health?.tableStats || []).map((t) => (
              <tr key={t.tableName}>
                <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800">{t.tableName}</td>
                <td className="py-3 px-4 text-right font-bold text-slate-900">{t.rowCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
