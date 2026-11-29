'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Send } from 'lucide-react';
import { adminApi, formatDateTime } from '@/lib/api';
import { Modal, PageHeader, StatusBadge } from '@/components/ui/Primitives';

interface TicketRow {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  ownerName?: string;
  assignedAdminName?: string;
  updatedAt: string;
}

interface TicketMessage {
  id: string;
  senderName: string;
  senderType: string;
  message: string;
  internalNote: boolean;
  createdAt: string;
}

export default function TicketsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [priority, setPriority] = useState('ALL');
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [selected, setSelected] = useState<{ ticket: TicketRow; messages: TicketMessage[] } | null>(null);
  const [reply, setReply] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTicket, setNewTicket] = useState({ subject: '', category: 'GENERAL', priority: 'MEDIUM', description: '' });

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ search, status, priority });
    const res = await adminApi<TicketRow[]>(`/tickets?${qs.toString()}`);
    setTickets(res);
  }, [search, status, priority]);

  useEffect(() => { load(); }, [load]);

  const openTicket = async (id: string) => {
    const detail = await adminApi<{ ticket: TicketRow; messages: TicketMessage[] }>(`/tickets/${id}`);
    setSelected(detail);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    await adminApi(`/tickets/${selected.ticket.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: reply, internalNote: isInternal }),
    });
    setReply('');
    openTicket(selected.ticket.id);
    load();
  };

  const changeStatus = async (id: string, nextStatus: string) => {
    await adminApi(`/tickets/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    openTicket(id);
    load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminApi('/tickets', { method: 'POST', body: JSON.stringify(newTicket) });
    setCreateOpen(false);
    setNewTicket({ subject: '', category: 'GENERAL', priority: 'MEDIUM', description: '' });
    load();
  };

  return (
    <div>
      <PageHeader
        title="Support Ticket Management"
        subtitle="Handle owner queries across login, subscriptions, payments, rent invoices & onboarding"
        actions={
          <button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-900 text-white rounded-lg text-sm font-semibold">
            <Plus className="w-4 h-4" /> New Ticket
          </button>
        }
      />

      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ticket #, subject, or owner..."
          className="flex-1 min-w-52 px-3 py-2 rounded-lg border border-slate-200 text-sm"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
          <option value="ALL">All Statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="IN_PROGRESS">IN PROGRESS</option>
          <option value="WAITING_FOR_USER">WAITING FOR USER</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="CLOSED">CLOSED</option>
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-200 text-sm">
          <option value="ALL">All Priorities</option>
          <option value="LOW">LOW</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="HIGH">HIGH</option>
          <option value="URGENT">URGENT</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">Ticket</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Updated</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4">
                  <p className="font-semibold text-slate-900">{t.ticketNumber}: {t.subject}</p>
                  <p className="text-xs text-slate-500">{t.ownerName || 'Internal'} • Assigned: {t.assignedAdminName || 'Unassigned'}</p>
                </td>
                <td className="py-3 px-4 text-xs font-semibold text-slate-600">{t.category}</td>
                <td className="py-3 px-4"><StatusBadge status={t.priority} /></td>
                <td className="py-3 px-4"><StatusBadge status={t.status} /></td>
                <td className="py-3 px-4 text-xs text-slate-500">{formatDateTime(t.updatedAt)}</td>
                <td className="py-3 px-4 text-right">
                  <button onClick={() => openTicket(t.id)} className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold">
                    Open Thread
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `${selected.ticket.ticketNumber} — ${selected.ticket.subject}` : ''} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl">
              <div className="flex items-center gap-2">
                <StatusBadge status={selected.ticket.status} />
                <StatusBadge status={selected.ticket.priority} />
              </div>
              <select
                value={selected.ticket.status}
                onChange={(e) => changeStatus(selected.ticket.id, e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
              >
                <option value="OPEN">OPEN</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="WAITING_FOR_USER">WAITING_FOR_USER</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <p className="text-slate-700 bg-white border border-slate-100 p-3 rounded-xl">{selected.ticket.description}</p>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {selected.messages.map((m) => (
                <div key={m.id} className={`p-3 rounded-xl border ${m.internalNote ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex justify-between text-xs text-slate-500 mb-1">
                    <span className="font-bold text-slate-800">{m.senderName} {m.internalNote ? '(Internal Note)' : ''}</span>
                    <span>{formatDateTime(m.createdAt)}</span>
                  </div>
                  <p className="text-slate-800">{m.message}</p>
                </div>
              ))}
            </div>

            <form onSubmit={sendMessage} className="space-y-2 pt-2 border-t border-slate-100">
              <textarea
                rows={2}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a reply or internal staff note..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                  Internal Note (hidden from owner)
                </label>
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold">
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Support Ticket">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <input required placeholder="Subject" value={newTicket.subject} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="grid grid-cols-2 gap-3">
            <select value={newTicket.category} onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200">
              <option value="LOGIN">Login Issues</option>
              <option value="SUBSCRIPTION">Subscription Issues</option>
              <option value="PAYMENT">Payment Issues</option>
              <option value="RENT_INVOICE">Rent Invoice Issues</option>
              <option value="TENANT_ONBOARDING">Tenant Onboarding</option>
              <option value="PROPERTY_CONFIG">Property Configuration</option>
              <option value="BUG_REPORT">Bug Reports</option>
              <option value="FEATURE_REQUEST">Feature Requests</option>
              <option value="GENERAL">General Enquiries</option>
            </select>
            <select value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-200">
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>
          <textarea rows={3} required placeholder="Describe the issue..." value={newTicket.description} onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold">Create Ticket</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
