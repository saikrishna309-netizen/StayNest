'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Database, Server, AlertTriangle, RefreshCw } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { AlertBanner, KpiCard, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface HealthResp {
  apiStatus: string;
  databaseStatus: string;
  databaseVersion: string;
  databaseLatencyMs: number;
  jvmUsedMemoryMb: number;
  jvmMaxMemoryMb: number;
  uptimeSeconds: number;
  appVersion: string;
  apiVersion: string;
  maintenanceMode: boolean;
  errorLogsCount: number;
  warnLogsCount: number;
  invoiceFailures: number;
  whatsappFailures: number;
  webhookFailures: number;
}

export default function SystemHealthPage() {
  const [health, setHealth] = useState<HealthResp | null>(null);
  const [msg, setMsg] = useState('');

  const load = () => adminApi<HealthResp>('/system/health').then(setHealth).catch(() => {});
  useEffect(() => { load(); }, []);

  const toggleMaintenance = async () => {
    if (!health) return;
    const next = !health.maintenanceMode;
    await adminApi('/system/settings', {
      method: 'PUT',
      body: JSON.stringify([{ settingKey: 'MAINTENANCE_MODE', settingValue: String(next) }]),
    });
    setMsg(`Maintenance mode ${next ? 'ENABLED' : 'DISABLED'}.`);
    load();
  };

  return (
    <div>
      <PageHeader
        title="System Health & Monitoring"
        subtitle="Live backend API, PostgreSQL database, JVM memory, background jobs & maintenance controls"
        actions={
          <>
            <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              onClick={toggleMaintenance}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
                health?.maintenanceMode ? 'bg-emerald-800' : 'bg-rose-600'
              }`}
            >
              {health?.maintenanceMode ? 'Disable Maintenance Mode' : 'Enable Maintenance Mode'}
            </button>
          </>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Backend API" value={health?.apiStatus || '—'} sub={`API ${health?.apiVersion || ''} • App ${health?.appVersion || ''}`} icon={Activity} accent="emerald" />
        <KpiCard label="Database" value={health?.databaseStatus || '—'} sub={`Latency: ${health?.databaseLatencyMs ?? 0} ms`} icon={Database} accent="emerald" />
        <KpiCard label="JVM Memory" value={`${health?.jvmUsedMemoryMb ?? 0} MB`} sub={`Max ${health?.jvmMaxMemoryMb ?? 0} MB • Uptime ${Math.floor((health?.uptimeSeconds || 0) / 60)}m`} icon={Server} accent="blue" />
        <KpiCard label="Errors / Warnings" value={`${health?.errorLogsCount ?? 0} / ${health?.warnLogsCount ?? 0}`} sub="Logged exceptions" icon={AlertTriangle} accent="amber" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Background Job & Integration Health</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span>Invoice Generation Failures</span>
            <StatusBadge status={(health?.invoiceFailures ?? 0) === 0 ? 'UP' : 'ERROR'} />
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span>WhatsApp Notification Failures</span>
            <StatusBadge status={(health?.whatsappFailures ?? 0) === 0 ? 'UP' : 'ERROR'} />
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span>Payment Webhook Failures</span>
            <StatusBadge status={(health?.webhookFailures ?? 0) === 0 ? 'UP' : 'ERROR'} />
          </div>
        </div>
      </div>
    </div>
  );
}
