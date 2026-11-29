'use client';

import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface Campaign {
  id: string;
  title: string;
  message: string;
  channel: string;
  targetAudience: string;
  sentCount: number;
  failedCount: number;
  status: string;
  createdBy: string;
  createdAt: string;
}

export default function NotificationsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [form, setForm] = useState({ title: '', message: '', channel: 'IN_APP', targetAudience: 'ALL_OWNERS', targetPlan: '', targetStatus: '' });
  const [msg, setMsg] = useState('');

  const load = () => adminApi<Campaign[]>('/campaigns').then(setCampaigns).catch(() => {});
  useEffect(() => { load(); }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/campaigns', { method: 'POST', body: JSON.stringify(form) });
    setForm({ title: '', message: '', channel: 'IN_APP', targetAudience: 'ALL_OWNERS', targetPlan: '', targetStatus: '' });
    setMsg('Notification campaign dispatched and logged.');
    load();
  };

  return (
    <div>
      <PageHeader title="Notifications" subtitle="Broadcast targeted campaigns to StayNest owners via In-App, Email or WhatsApp" />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSend} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
          <h3 className="font-bold text-slate-900">Send Campaign</h3>
          <input required placeholder="Campaign Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
            <option value="IN_APP">In-App Notification</option>
            <option value="EMAIL">Email</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
          <select value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
            <option value="ALL_OWNERS">All Owners</option>
            <option value="BY_PLAN">By Subscription Plan</option>
            <option value="BY_STATUS">By Account Status</option>
          </select>
          <textarea required rows={4} placeholder="Notification message..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <button type="submit" className="w-full py-2.5 bg-emerald-900 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-2">
            <Send className="w-4 h-4" /> Dispatch Campaign
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-bold text-slate-900 mb-4">Delivery History</h3>
          <div className="divide-y divide-slate-100 text-sm">
            {campaigns.map((c) => (
              <div key={c.id} className="py-3 flex justify-between items-start gap-4">
                <div>
                  <p className="font-semibold text-slate-900">{c.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{c.message}</p>
                  <p className="text-xs text-slate-400 mt-1">{c.channel} • {c.targetAudience} • Sent: {c.sentCount}, Failed: {c.failedCount} • {formatDateTime(c.createdAt)}</p>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
