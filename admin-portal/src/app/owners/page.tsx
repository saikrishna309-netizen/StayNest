'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Eye } from 'lucide-react';
import { adminApi, formatDate } from '@/lib/api';
import { AlertBanner, EmptyState, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface OwnerRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  status: string;
  businessName?: string;
  kycStatus?: string;
  propertyCount: number;
  bedCount: number;
  planName?: string;
  subscriptionStatus?: string;
  createdAt: string;
}

export default function OwnersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<OwnerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ search, status, page: String(page), size: '15' });
      const res = await adminApi<{ items: OwnerRow[]; total: number }>(`/owners?${qs.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load owners');
    } finally {
      setLoading(false);
    }
  }, [search, status, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Owner Management"
        subtitle="Manage all registered PG, Hostel, Co-Living & Rental Building owners"
      />

      {error && <AlertBanner type="error" message={error} />}

      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            placeholder="Search by owner name, email, phone, or owner ID..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(0); }}
          className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING_VERIFICATION">Inactive / Pending</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {!loading && items.length === 0 ? (
        <EmptyState title="No owners found" description="Try adjusting your search query or account status filter." />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Owner</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Portfolio</th>
                  <th className="py-3 px-4">Subscription</th>
                  <th className="py-3 px-4">KYC</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{o.fullName}</p>
                      <p className="text-xs text-slate-400">{o.businessName || o.id.slice(0, 8)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-700">{o.email}</p>
                      <p className="text-xs text-slate-500">{o.phone}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-800">{o.propertyCount}</span> properties •{' '}
                      <span className="text-slate-600">{o.bedCount} beds</span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{o.planName || 'Free / None'}</p>
                      {o.subscriptionStatus && <StatusBadge status={o.subscriptionStatus} />}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={o.kycStatus === 'VERIFIED' ? 'APPROVED' : (o.kycStatus || 'PENDING')} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">{formatDate(o.createdAt)}</td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/owners/${o.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {items.length} of {total} owners</span>
            <div className="flex gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                disabled={(page + 1) * 15 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
