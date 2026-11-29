'use client';

import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface CouponRow {
  id: string;
  code: string;
  description?: string;
  discountType: string;
  discountValue: number;
  maxUses: number;
  usedCount: number;
  validUntil?: string;
  active: boolean;
}

export default function CouponsPage() {
  const [items, setItems] = useState<CouponRow[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', description: '', discountType: 'PERCENTAGE', discountValue: '20', maxUses: '100', validUntil: '' });
  const [msg, setMsg] = useState('');

  const load = () => adminApi<CouponRow[]>('/coupons').then(setItems).catch(() => {});
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code: form.code,
        description: form.description,
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        maxUses: Number(form.maxUses),
        validUntil: form.validUntil || null,
        active: true,
      }),
    });
    setOpen(false);
    setMsg('Discount coupon created.');
    load();
  };

  const toggle = async (id: string) => {
    await adminApi(`/coupons/${id}/toggle`, { method: 'PATCH' });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Coupons & Discounts"
        subtitle="Create promotional discount codes for StayNest subscription plans"
        actions={
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
            <Plus className="w-4 h-4" /> Create Coupon
          </button>
        }
      />
      {msg && <AlertBanner type="success" message={msg} />}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Discount</th>
              <th className="py-3 px-4">Usage</th>
              <th className="py-3 px-4">Valid Until</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((c) => (
              <tr key={c.id}>
                <td className="py-3 px-4 font-mono font-bold text-emerald-900">{c.code}</td>
                <td className="py-3 px-4">{c.discountType === 'PERCENTAGE' ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`}</td>
                <td className="py-3 px-4">{c.usedCount} / {c.maxUses}</td>
                <td className="py-3 px-4 text-xs text-slate-500">{c.validUntil || 'No expiry'}</td>
                <td className="py-3 px-4"><StatusBadge status={c.active ? 'ACTIVE' : 'PAUSED'} /></td>
                <td className="py-3 px-4 text-right">
                  <button onClick={() => toggle(c.id)} className="px-3 py-1 rounded bg-slate-100 text-xs font-semibold">
                    {c.active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Discount Coupon">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <input required placeholder="Code (e.g. LAUNCH25)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 uppercase" />
          <input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200">
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FLAT">Flat (₹)</option>
            </select>
            <input type="number" required value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" required placeholder="Max uses" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200" />
            <input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
