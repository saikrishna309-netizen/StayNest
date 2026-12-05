'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { adminApi, formatINR } from '@/lib/api';
import { PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface SearchResults {
  owners: { id: string; fullName: string; email: string; phone: string; status: string }[];
  properties: { id: string; name: string; propertyType: string; approvalStatus: string }[];
  tenants: { id: string; fullName: string; phone: string; kycVerified: boolean }[];
  subscriptions: { id: string; ownerName: string; planName: string; status: string; endDate: string }[];
  transactions: { id: string; invoiceNumber?: string; gatewayTxnId?: string; amountPaise: number; status: string }[];
  tickets: { id: string; ticketNumber: string; subject: string; status: string; priority: string }[];
}

export default function GlobalSearchPage() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResults | null>(null);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    const data = await adminApi<SearchResults>(`/global-search?q=${encodeURIComponent(q.trim())}`);
    setRes(data);
  };

  return (
    <div>
      <PageHeader title="Global Search" subtitle="Search across Owners, Properties, Tenants, Subscriptions, Invoices, Transactions & Tickets" />

      <form onSubmit={runSearch} className="bg-white rounded-xl border border-slate-200 p-4 mb-6 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Enter Owner ID, Name, Phone, Email, Property, Tenant, Subscription, Invoice, Txn or Ticket #..."
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm"
          />
        </div>
        <button type="submit" className="px-5 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">Search</button>
      </form>

      {res && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">Owners ({res.owners.length})</h3>
            <div className="divide-y divide-slate-100">
              {res.owners.map((o) => (
                <Link key={o.id} href={`/owners/${o.id}`} className="py-2.5 flex justify-between hover:bg-slate-50 px-2 rounded">
                  <span><strong>{o.fullName}</strong> • {o.email} • {o.phone}</span>
                  <StatusBadge status={o.status} />
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">Properties ({res.properties.length})</h3>
            <div className="divide-y divide-slate-100">
              {res.properties.map((p) => (
                <div key={p.id} className="py-2.5 flex justify-between">
                  <span><strong>{p.name}</strong> ({p.propertyType})</span>
                  <StatusBadge status={p.approvalStatus} />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">Tenants ({res.tenants.length})</h3>
            <div className="divide-y divide-slate-100">
              {res.tenants.map((t) => (
                <div key={t.id} className="py-2.5 flex justify-between">
                  <span><strong>{t.fullName}</strong> • {t.phone}</span>
                  <StatusBadge status={t.kycVerified ? 'VERIFIED' : 'PENDING'} />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">Subscriptions & Transactions ({res.subscriptions.length + res.transactions.length})</h3>
            <div className="divide-y divide-slate-100">
              {res.subscriptions.map((s) => (
                <div key={s.id} className="py-2 flex justify-between">
                  <span>{s.ownerName} • {s.planName}</span>
                  <StatusBadge status={s.status} />
                </div>
              ))}
              {res.transactions.map((t) => (
                <div key={t.id} className="py-2 flex justify-between">
                  <span className="font-mono text-xs">{t.invoiceNumber || t.gatewayTxnId} • {formatINR(t.amountPaise)}</span>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 lg:col-span-2">
            <h3 className="font-bold text-slate-900 mb-3">Support Tickets ({res.tickets.length})</h3>
            <div className="divide-y divide-slate-100">
              {res.tickets.map((t) => (
                <div key={t.id} className="py-2 flex justify-between">
                  <span><strong>{t.ticketNumber}</strong>: {t.subject}</span>
                  <StatusBadge status={t.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
