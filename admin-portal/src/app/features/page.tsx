'use client';

import React, { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { AlertBanner, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface FeatureFlag {
  id: string;
  flagKey: string;
  name: string;
  description: string;
  enabledGlobally: boolean;
  allowedPlans: string;
  betaOwnerIds: string;
}

export default function FeaturesPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [msg, setMsg] = useState('');

  const load = () => adminApi<FeatureFlag[]>('/features').then(setFlags).catch(() => {});
  useEffect(() => { load(); }, []);

  const toggle = async (f: FeatureFlag) => {
    await adminApi(`/features/${f.id}/toggle`, { method: 'PATCH' });
    setMsg(`Feature ${f.flagKey} toggled.`);
    load();
  };

  return (
    <div>
      <PageHeader title="Feature Management" subtitle="Backend-enforced feature flags, beta rollouts & plan gating" />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {flags.map((f) => (
          <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-[11px] font-bold text-emerald-700">{f.flagKey}</span>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">{f.name}</h3>
              <p className="text-xs text-slate-500 mt-1">{f.description}</p>
              <p className="text-xs text-slate-400 mt-2">Allowed Plans: {f.allowedPlans}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusBadge status={f.enabledGlobally ? 'ACTIVE' : 'PAUSED'} />
              <button
                onClick={() => toggle(f)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  f.enabledGlobally ? 'bg-slate-100 text-slate-700' : 'bg-emerald-900 text-white'
                }`}
              >
                {f.enabledGlobally ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
