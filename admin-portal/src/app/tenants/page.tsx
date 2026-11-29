'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { adminApi, formatDate, formatINR } from '@/lib/api';
import { PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface TenantRow {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  kycVerified: boolean;
  idProofType?: string;
  maskedIdProof: string;
  propertyName?: string;
  roomNumber?: string;
  stayStatus?: string;
  monthlyRentPaise?: number;
  createdAt: string;
}

export default function TenantsOverviewPage() {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<TenantRow[]>([]);

  const load = useCallback(async () => {
    const res = await adminApi<{ items: TenantRow[] }>(`/tenants?search=${encodeURIComponent(search)}&size=30`);
    setItems(res.items || []);
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader title="Tenant Overview" subtitle="Platform-wide resident directory with masked KYC identifiers" />
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tenant by name or phone..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Tenant</th>
              <th className="py-3 px-4">Property / Unit</th>
              <th className="py-3 px-4">Monthly Rent</th>
              <th className="py-3 px-4">KYC (Masked)</th>
              <th className="py-3 px-4">Stay Status</th>
              <th className="py-3 px-4">Added</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((t) => (
              <tr key={t.id}>
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-900">{t.fullName}</p>
                  <p className="text-xs text-slate-500">{t.phone}</p>
                </td>
                <td className="py-3 px-4">{t.propertyName ? `${t.propertyName} (${t.roomNumber || '—'})` : 'Unassigned'}</td>
                <td className="py-3 px-4 font-semibold">{t.monthlyRentPaise ? formatINR(t.monthlyRentPaise) : '—'}</td>
                <td className="py-3 px-4 text-xs">
                  <span className="font-mono text-slate-700">{t.maskedIdProof}</span>{' '}
                  <StatusBadge status={t.kycVerified ? 'VERIFIED' : 'PENDING'} />
                </td>
                <td className="py-3 px-4"><StatusBadge status={t.stayStatus || 'INACTIVE'} /></td>
                <td className="py-3 px-4 text-xs text-slate-500">{formatDate(t.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
