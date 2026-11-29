'use client';

import React, { useEffect, useState } from 'react';
import { adminApi, formatDateTime } from '@/lib/api';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { AlertBanner, PageHeader } from '@/components/ui/Primitives';

interface SettingItem {
  settingKey: string;
  settingValue: string;
  category: string;
  description?: string;
}

interface SessionItem {
  id: string;
  ipAddress?: string;
  userAgent?: string;
  expiresAt: string;
  revoked: boolean;
  createdAt: string;
}

export default function SettingsPage() {
  const { admin, refreshMe } = useAdminAuth();
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [msg, setMsg] = useState('');

  const load = () => {
    adminApi<SettingItem[]>('/system/settings').then(setSettings).catch(() => {});
    adminApi<SessionItem[]>('/auth/sessions').then(setSessions).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/system/settings', { method: 'PUT', body: JSON.stringify(settings) });
    setMsg('Global system settings saved and audited.');
  };

  const toggle2fa = async () => {
    await adminApi('/auth/toggle-2fa', {
      method: 'POST',
      body: JSON.stringify({ enabled: !admin?.twoFactorEnabled }),
    });
    await refreshMe();
    setMsg('Two-factor authentication setting updated.');
  };

  const revokeSession = async (id: string) => {
    await adminApi(`/auth/sessions/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div>
      <PageHeader title="Global Settings & Admin Security" subtitle="Configure platform rules, billing GST, maintenance mode, 2FA & active sessions" />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveSettings} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Global Application Configuration</h3>
          {settings.map((s, idx) => (
            <div key={s.settingKey}>
              <label className="block text-xs font-bold text-slate-700">{s.settingKey}</label>
              {s.description && <p className="text-[11px] text-slate-400 mb-1">{s.description}</p>}
              <input
                value={s.settingValue}
                onChange={(e) => {
                  const copy = [...settings];
                  copy[idx] = { ...s, settingValue: e.target.value };
                  setSettings(copy);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            </div>
          ))}
          <button type="submit" className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
            Save Configuration
          </button>
        </form>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Two-Factor Authentication (2FA)</h3>
              <p className="text-xs text-slate-500 mt-1">Require 6-digit verification code on admin sign-in</p>
            </div>
            <button onClick={toggle2fa} className="px-4 py-2 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold">
              {admin?.twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Active Admin Sessions</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {sessions.slice(0, 6).map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{s.ipAddress || 'Unknown IP'}</p>
                    <p className="text-slate-400 truncate">{s.userAgent || 'Browser'}</p>
                    <p className="text-slate-400">Expires {formatDateTime(s.expiresAt)}</p>
                  </div>
                  {!s.revoked ? (
                    <button onClick={() => revokeSession(s.id)} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-semibold">
                      Revoke
                    </button>
                  ) : (
                    <span className="text-slate-400">Revoked</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
