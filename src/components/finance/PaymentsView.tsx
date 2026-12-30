import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { Payment, Client } from '../../types';
import { Check, X, Plus, Lock, Unlock } from 'lucide-react';

interface PaymentsViewProps {
  initialTab?: 'all' | 'verification' | 'collections' | 'grace';
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ initialTab = 'all' }) => {
  const [tab, setTab] = useState<'all' | 'verification' | 'collections' | 'grace'>(initialTab);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [dueGrace, setDueGrace] = useState<{ dueToday: any[]; graceList: any[]; overdue: any[] }>({ dueToday: [], graceList: [], overdue: [] });
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ client_id: '', amount: '', payment_method: 'UPI', transaction_id: '', payment_date: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, cRes, gRes] = await Promise.all([
        api.getPayments(tab === 'verification' ? { status: 'pending_verification' } : {}),
        api.getCRMClients(),
        api.getFinanceDueGrace().catch(() => ({ dueToday: [], graceList: [], overdue: [] })),
      ]);
      setPayments(pRes.payments || []);
      setClients(cRes.clients || []);
      setDueGrace(gRes);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tab]);

  const handleVerify = async (id: string, status: 'verified' | 'rejected') => {
    const notes = status === 'rejected' ? window.prompt('Rejection reason:') || 'Rejected' : 'Verified';
    await api.verifyPayment(id, status, notes);
    load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCRMPayment({ ...form, amount: Number(form.amount || 0) });
      setShowAdd(false);
      setForm({ client_id: '', amount: '', payment_method: 'UPI', transaction_id: '', payment_date: '' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleLock = async (clientId: string, currentlyLocked: boolean) => {
    const reason = window.prompt(currentlyLocked ? 'Unlock reason (optional):' : 'Mandatory lock reason:');
    if (!currentlyLocked && (!reason || !reason.trim())) return;
    if (reason === null) return;
    await api.toggleClientPortalLock(clientId, !currentlyLocked, reason || 'Unlocked after payment');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(['all', 'verification', 'collections', 'grace'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                tab === t ? 'bg-[#2563EB] text-white' : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {t === 'verification' ? 'Verification Queue' : t === 'grace' ? `Grace & Overdue (${dueGrace.graceList.length + dueGrace.overdue.length})` : t}
            </button>
          ))}
        </div>
        <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
          <Plus className="h-3.5 w-3.5" /> Record Payment
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
              <th className="p-3">Receipt #</th>
              <th className="p-3">Client</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Method / UTR</th>
              <th className="p-3">Date</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading ? (
              <tr><td colSpan={7} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
            ) : payments.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-[#94A3B8]">No payments found</td></tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-mono text-[#64748B]">{p.receipt_number}</td>
                  <td className="p-3 font-semibold text-[#1E293B]">{p.client_name || '-'}</td>
                  <td className="p-3 font-semibold">₹{Number(p.amount || 0).toLocaleString('en-IN')}</td>
                  <td className="p-3">{p.payment_method} {p.transaction_id ? `(${p.transaction_id})` : ''}</td>
                  <td className="p-3">{p.payment_date || '-'}</td>
                  <td className="p-3 capitalize">{p.status}</td>
                  <td className="p-3 text-right space-x-2">
                    {(p.status === 'pending_verification' || p.status === 'pending') && (
                      <>
                        <button onClick={() => handleVerify(p.id, 'verified')} className="inline-flex items-center gap-0.5 text-emerald-600 hover:underline font-semibold cursor-pointer">
                          <Check className="h-3.5 w-3.5" /> Verify
                        </button>
                        <button onClick={() => handleVerify(p.id, 'rejected')} className="inline-flex items-center gap-0.5 text-red-600 hover:underline font-semibold cursor-pointer">
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {tab === 'grace' && (
        <div className="crm-card p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase text-[#64748B]">6-Day Grace Period &amp; Overdue Portal Lock</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                  <th className="p-2.5">Client</th>
                  <th className="p-2.5">Due Date</th>
                  <th className="p-2.5">Grace / Overdue</th>
                  <th className="p-2.5">Portal</th>
                  <th className="p-2.5 text-right">Lock / Unlock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {[...dueGrace.graceList, ...dueGrace.overdue, ...dueGrace.dueToday].length === 0 ? (
                  <tr><td colSpan={5} className="p-4 text-center text-[#94A3B8]">No dues in grace or overdue</td></tr>
                ) : [...dueGrace.graceList, ...dueGrace.overdue, ...dueGrace.dueToday].map((r) => (
                  <tr key={r.id}>
                    <td className="p-2.5 font-semibold">{r.client_name} ({r.client_number})</td>
                    <td className="p-2.5">{r.due_date}</td>
                    <td className="p-2.5">
                      {r.grace_day ? <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold">Day {r.grace_day} / 6</span>
                        : r.days_overdue > 6 ? <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold">{r.days_overdue}d Overdue</span>
                        : <span>Due Today</span>}
                    </td>
                    <td className="p-2.5">{r.portal_locked ? <span className="text-red-700 font-semibold">Locked ({r.portal_lock_reason})</span> : 'Active'}</td>
                    <td className="p-2.5 text-right">
                      <button onClick={() => handleToggleLock(r.client_id, Boolean(r.portal_locked))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] font-semibold cursor-pointer">
                        {r.portal_locked ? <><Unlock className="h-3.5 w-3.5 text-emerald-700" /> Unlock</> : <><Lock className="h-3.5 w-3.5 text-red-700" /> Lock</>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Record Manual Payment</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="">Select Client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.client_number})</option>)}
              </select>
              <input required type="number" placeholder="Amount (₹)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="UPI">UPI</option>
                <option value="NEFT">NEFT</option>
                <option value="IMPS">IMPS</option>
                <option value="RTGS">RTGS</option>
                <option value="Cash">Cash</option>
              </select>
              <input placeholder="UTR / Transaction ID" value={form.transaction_id} onChange={(e) => setForm({ ...form, transaction_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">Submit</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
