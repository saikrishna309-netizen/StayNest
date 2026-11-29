'use client';

import React, { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface Schedule {
  id: string;
  title: string;
  announcement: string;
  active: boolean;
  createdBy: string;
  createdAt: string;
}

export default function AnnouncementsPage() {
  const [items, setItems] = useState<Schedule[]>([]);
  const [title, setTitle] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => adminApi<Schedule[]>('/system/maintenance').then(setItems).catch(() => {});
  useEffect(() => { load(); }, []);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/system/maintenance', {
      method: 'POST',
      body: JSON.stringify({ title, announcement, active: false }),
    });
    setTitle('');
    setAnnouncement('');
    setMsg('Announcement published.');
    load();
  };

  return (
    <div>
      <PageHeader title="Platform Announcements" subtitle="Publish release notes, feature launches & maintenance notices" />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={publish} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-sm">
          <h3 className="font-bold text-slate-900">Publish Announcement</h3>
          <input required placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <textarea required rows={4} placeholder="Announcement details..." value={announcement} onChange={(e) => setAnnouncement(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <button type="submit" className="w-full py-2.5 bg-emerald-900 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-2">
            <Megaphone className="w-4 h-4" /> Publish Notice
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 divide-y divide-slate-100 text-sm">
          {items.map((a) => (
            <div key={a.id} className="py-3 flex justify-between items-start">
              <div>
                <p className="font-semibold text-slate-900">{a.title}</p>
                <p className="text-xs text-slate-600 mt-1">{a.announcement}</p>
                <p className="text-xs text-slate-400 mt-1">{a.createdBy} • {formatDateTime(a.createdAt)}</p>
              </div>
              <StatusBadge status={a.active ? 'ACTIVE' : 'RESOLVED'} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
