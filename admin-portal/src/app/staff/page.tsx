'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface StaffRow {
  id: string;
  email: string;
  fullName: string;
  role: string;
  active: boolean;
  lastLoginAt?: string;
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'SUPPORT_STAFF' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = () => adminApi<StaffRow[]>('/system/staff').then(setStaff).catch(() => {});
  useEffect(() => { load(); }, []);

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await adminApi('/system/staff', { method: 'POST', body: JSON.stringify(form) });
      setOpen(false);
      setForm({ fullName: '', email: '', password: '', role: 'SUPPORT_STAFF' });
      setMsg('Admin staff account created.');
      load();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to create staff');
    }
  };

  const toggleActive = async (s: StaffRow) => {
    await adminApi(`/system/staff/${s.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !s.active }),
    });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Admin Staff & Roles"
        subtitle="Role-based access control for Super Admin, Admin, Support, Finance, Technical & Verification staff"
        actions={
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
            <Plus className="w-4 h-4" /> Add Staff
          </button>
        }
      />
      {msg && <AlertBanner type="success" message={msg} />}
      {err && <AlertBanner type="error" message={err} />}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Staff Member</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Last Login</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-900">{s.fullName}</p>
                  <p className="text-xs text-slate-500">{s.email}</p>
                </td>
                <td className="py-3 px-4 font-semibold text-xs text-emerald-900">{s.role.replace(/_/g, ' ')}</td>
                <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(s.lastLoginAt)}</td>
                <td className="py-3 px-4"><StatusBadge status={s.active ? 'ACTIVE' : 'SUSPENDED'} /></td>
                <td className="py-3 px-4 text-right">
                  {s.role !== 'SUPER_ADMIN' && (
                    <button onClick={() => toggleActive(s)} className="px-3 py-1 rounded bg-slate-100 text-xs font-semibold">
                      {s.active ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Admin Staff Account">
        <form onSubmit={createStaff} className="space-y-3 text-sm">
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <input required type="email" placeholder="Work Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <input required type="password" placeholder="Temporary Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
            <option value="ADMIN">Admin</option>
            <option value="SUPPORT_STAFF">Support Staff</option>
            <option value="FINANCE_ADMIN">Finance Admin</option>
            <option value="TECHNICAL_ADMIN">Technical Admin</option>
            <option value="VERIFICATION_STAFF">Verification Staff</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Create Staff</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
