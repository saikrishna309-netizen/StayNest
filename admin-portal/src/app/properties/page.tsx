'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search, Eye, Flag, Ban, CheckCircle } from 'lucide-react';
import { adminApi, formatINR } from '@/lib/api';
import { AlertBanner, Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface PropertyRow {
  id: string;
  name: string;
  propertyType: string;
  approvalStatus: string;
  published: boolean;
  cityName?: string;
  ownerName?: string;
  roomCount: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  maintenanceBeds: number;
}

interface PropertyTenantRow {
  id: string;
  fullName: string;
  phone: string;
  maskedIdProof: string;
  kycVerified: boolean;
  roomNumber?: string;
  bedLabel?: string;
  stayStatus?: string;
  monthlyRentPaise?: number;
}

export default function PropertiesPage() {
  const [search, setSearch] = useState('');
  const [propertyType, setPropertyType] = useState('ALL');
  const [items, setItems] = useState<PropertyRow[]>([]);
  const [selected, setSelected] = useState<{
    property: Record<string, string | boolean>;
    rooms: Record<string, string | number>[];
    tenants?: PropertyTenantRow[];
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ search, propertyType, size: '30' });
      const res = await adminApi<{ items: PropertyRow[] }>(`/properties?${qs.toString()}`);
      setItems(res.items || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load properties');
    }
  }, [search, propertyType]);

  useEffect(() => {
    load();
  }, [load]);

  const inspect = async (id: string) => {
    const detail = await adminApi<{ property: Record<string, string | boolean>; rooms: Record<string, string | number>[]; tenants?: PropertyTenantRow[] }>(`/properties/${id}`);
    setSelected(detail);
  };

  const updateStatus = async (id: string, approvalStatus: string, published: boolean, reason = '') => {
    await adminApi(`/properties/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ approvalStatus, published, reason }),
    });
    setMsg(`Property updated to ${approvalStatus}`);
    load();
  };

  return (
    <div>
      <PageHeader title="Property Management" subtitle="Inspect, verify, flag, or disable registered properties across India" />
      {msg && <AlertBanner type="success" message={msg} />}
      {error && <AlertBanner type="error" message={error} />}

      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by property name, city, owner, or property ID..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm"
          />
        </div>
        <select
          value={propertyType}
          onChange={(e) => setPropertyType(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium bg-white"
        >
          <option value="ALL">All Types</option>
          <option value="PG">PG</option>
          <option value="HOSTEL">Hostel</option>
          <option value="CO_LIVING">Co-Living</option>
          <option value="RENTAL_BUILDING">Rental Building</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Property</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Beds (Occ / Vac / Maint)</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.cityName || 'India'}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{p.ownerName || '—'}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-600">{p.propertyType}</td>
                  <td className="py-3 px-4 text-xs">
                    <strong>{p.totalBeds}</strong> total ({p.occupiedBeds} occ • {p.vacantBeds} vac • {p.maintenanceBeds} maint)
                  </td>
                  <td className="py-3 px-4"><StatusBadge status={p.approvalStatus} /></td>
                  <td className="py-3 px-4 text-right space-x-1.5">
                    <button onClick={() => inspect(p.id)} className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold">
                      <Eye className="w-3.5 h-3.5 inline mr-1" />View
                    </button>
                    <button onClick={() => updateStatus(p.id, 'APPROVED', true)} className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 text-xs font-semibold">
                      <CheckCircle className="w-3.5 h-3.5 inline mr-1" />Approve
                    </button>
                    <button onClick={() => updateStatus(p.id, 'REJECTED', false, 'Flagged suspicious')} className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 text-xs font-semibold">
                      <Flag className="w-3.5 h-3.5 inline mr-1" />Flag
                    </button>
                    <button onClick={() => updateStatus(p.id, 'SUSPENDED', false, 'Disabled by Admin')} className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-xs font-semibold">
                      <Ban className="w-3.5 h-3.5 inline mr-1" />Disable
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={String(selected?.property?.name || 'Property Config')} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl">
              <p><span className="text-slate-500">Owner:</span> <strong>{String(selected.property.ownerName)}</strong></p>
              <p><span className="text-slate-500">Phone:</span> {String(selected.property.ownerPhone)}</p>
              <p><span className="text-slate-500">City:</span> {String(selected.property.cityName || '—')}</p>
              <p><span className="text-slate-500">Type:</span> {String(selected.property.property_type)}</p>
            </div>
            <h4 className="font-bold text-slate-800">Tenants in this Property ({selected.tenants?.length ?? 0})</h4>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-64 overflow-y-auto">
              {(!selected.tenants || selected.tenants.length === 0) ? (
                <p className="p-3 text-xs text-slate-400">No tenants allocated to this property yet.</p>
              ) : (
                selected.tenants.map((t) => (
                  <div key={t.id} className="p-3 flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-slate-900">{t.fullName} <span className="text-xs font-normal text-slate-500">• {t.phone}</span></p>
                      <p className="text-xs text-slate-500">
                        Unit {t.roomNumber || '—'} {t.bedLabel ? `(${t.bedLabel})` : ''} • Rent {t.monthlyRentPaise ? formatINR(t.monthlyRentPaise) : '—'} • KYC: <span className="font-mono">{t.maskedIdProof}</span>
                      </p>
                    </div>
                    <StatusBadge status={t.stayStatus || 'ACTIVE'} />
                  </div>
                ))
              )}
            </div>

            <h4 className="font-bold text-slate-800">Floor & Room Configuration</h4>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {selected.rooms.map((r) => (
                <div key={String(r.id)} className="p-3 flex justify-between items-center">
                  <div>
                    <p className="font-semibold">Floor {String(r.floorNumber)} • Room {String(r.roomNumber)}</p>
                    <p className="text-xs text-slate-500">{String(r.sharingType)} • Rent {formatINR(Number(r.rentMonthlyPaise))}</p>
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    {String(r.occupiedBeds)}/{String(r.capacity)} occupied
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
