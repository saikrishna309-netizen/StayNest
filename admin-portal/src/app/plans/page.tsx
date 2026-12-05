'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Archive, Edit2 } from 'lucide-react';
import { adminApi, formatINR } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface PlanRow {
  id: string;
  planCode: string;
  name: string;
  description?: string;
  priceMonthlyPaise: number;
  priceAnnualPaise: number;
  maxProperties: number;
  maxRooms: number;
  maxBeds: number;
  maxStaffSeats: number;
  trialDays: number;
  durationDays: number;
  active: boolean;
  archived: boolean;
}

export default function PlansPage() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [form, setForm] = useState({
    planCode: '',
    name: '',
    description: '',
    monthlyRupees: '999',
    annualRupees: '9990',
    maxProperties: '3',
    maxRooms: '50',
    maxBeds: '150',
    maxStaffSeats: '5',
    trialDays: '14',
    durationDays: '30',
  });
  const [msg, setMsg] = useState('');

  const load = () => adminApi<PlanRow[]>('/plans').then(setPlans).catch(() => {});
  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      planCode: '',
      name: '',
      description: '',
      monthlyRupees: '999',
      annualRupees: '9990',
      maxProperties: '3',
      maxRooms: '50',
      maxBeds: '150',
      maxStaffSeats: '5',
      trialDays: '14',
      durationDays: '30',
    });
    setModalOpen(true);
  };

  const openEdit = (p: PlanRow) => {
    setEditing(p);
    setForm({
      planCode: p.planCode,
      name: p.name,
      description: p.description || '',
      monthlyRupees: String(Math.round(p.priceMonthlyPaise / 100)),
      annualRupees: String(Math.round((p.priceAnnualPaise || p.priceMonthlyPaise * 10) / 100)),
      maxProperties: String(p.maxProperties),
      maxRooms: String(p.maxRooms),
      maxBeds: String(p.maxBeds || 50),
      maxStaffSeats: String(p.maxStaffSeats),
      trialDays: String(p.trialDays || 14),
      durationDays: String(p.durationDays || 30),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      planCode: form.planCode,
      name: form.name,
      description: form.description,
      priceMonthlyPaise: Number(form.monthlyRupees) * 100,
      priceAnnualPaise: Number(form.annualRupees) * 100,
      maxProperties: Number(form.maxProperties),
      maxRooms: Number(form.maxRooms),
      maxBeds: Number(form.maxBeds),
      maxStaffSeats: Number(form.maxStaffSeats),
      trialDays: Number(form.trialDays),
      durationDays: Number(form.durationDays),
    };
    if (editing) {
      await adminApi(`/plans/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      setMsg('Subscription plan updated.');
    } else {
      await adminApi('/plans', { method: 'POST', body: JSON.stringify(payload) });
      setMsg('New subscription plan created.');
    }
    setModalOpen(false);
    load();
  };

  const toggleArchive = async (p: PlanRow) => {
    await adminApi(`/plans/${p.id}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived: !p.archived }),
    });
    setMsg(p.archived ? 'Plan restored.' : 'Plan archived.');
    load();
  };

  return (
    <div>
      <PageHeader
        title="Subscription Plans"
        subtitle="Configure SaaS tiers (Free Trial, Basic, Standard, Premium, Enterprise)"
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 hover:bg-emerald-950 text-white rounded-lg text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Plan
          </button>
        }
      />

      {msg && <AlertBanner type="success" message={msg} />}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {plans.map((p) => (
          <div key={p.id} className={`bg-white rounded-xl border p-5 flex flex-col justify-between ${p.archived ? 'opacity-60 border-slate-200' : 'border-emerald-200/80'}`}>
            <div>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">{p.planCode}</span>
                  <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                </div>
                <StatusBadge status={p.archived ? 'CANCELLED' : p.active ? 'ACTIVE' : 'PAUSED'} />
              </div>
              <p className="text-xs text-slate-500 mb-4">{p.description || 'StayNest SaaS management plan'}</p>
              <div className="flex items-baseline gap-2 mb-4">
                <span className="text-2xl font-extrabold text-slate-900">{formatINR(p.priceMonthlyPaise)}</span>
                <span className="text-xs text-slate-500">
                  /month •{' '}
                  <strong className="text-orange-700">
                    {formatINR(p.priceAnnualPaise || Math.round(p.priceMonthlyPaise * 12 * 0.9))}/year (10% off)
                  </strong>
                </span>
              </div>
              <ul className="text-xs text-slate-600 space-y-1.5 border-t border-slate-100 pt-3">
                <li>Max Properties: <strong>{p.maxProperties}</strong></li>
                <li>Max Rooms / Beds: <strong>{p.maxRooms} rooms / {p.maxBeds || 50} beds</strong></li>
                <li>Max Staff Seats: <strong>{p.maxStaffSeats}</strong></li>
                <li>Trial / Cycle: <strong>{p.trialDays || 14}d trial • {p.durationDays || 30}d billing</strong></li>
              </ul>
            </div>
            <div className="flex gap-2 mt-5 pt-3 border-t border-slate-100">
              <button onClick={() => openEdit(p)} className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold">
                <Edit2 className="w-3.5 h-3.5 inline mr-1" />Edit
              </button>
              <button onClick={() => toggleArchive(p)} className="flex-1 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold">
                <Archive className="w-3.5 h-3.5 inline mr-1" />{p.archived ? 'Restore' : 'Archive'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Subscription Plan' : 'Create Subscription Plan'}>
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Plan Code</label>
              <input required value={form.planCode} onChange={(e) => setForm({ ...form, planCode: e.target.value })} placeholder="ENTERPRISE" className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Plan Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Enterprise Plan" className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Monthly Price (₹)</label>
              <input type="number" required value={form.monthlyRupees} onChange={(e) => setForm({ ...form, monthlyRupees: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Annual Price (₹)</label>
              <input type="number" required value={form.annualRupees} onChange={(e) => setForm({ ...form, annualRupees: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max Properties</label>
              <input type="number" required value={form.maxProperties} onChange={(e) => setForm({ ...form, maxProperties: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max Rooms</label>
              <input type="number" required value={form.maxRooms} onChange={(e) => setForm({ ...form, maxRooms: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max Beds</label>
              <input type="number" required value={form.maxBeds} onChange={(e) => setForm({ ...form, maxBeds: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Max Staff</label>
              <input type="number" required value={form.maxStaffSeats} onChange={(e) => setForm({ ...form, maxStaffSeats: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Save Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
