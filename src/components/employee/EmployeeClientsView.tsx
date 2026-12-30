import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatIST } from '../../utils/date';
import { Search, Plus, X, Settings2, MailCheck, Trash2 } from 'lucide-react';

export const EmployeeClientsView: React.FC = () => {
  const { user } = useAuth();
  const canAssign = user?.role === 'admin' || user?.role === 'manager';
  const [clients, setClients] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', total_debt: '', sx_services_fee: '' });
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<{ client: any; lenders: any[]; assignments: any[] } | null>(null);
  const [staffOpts, setStaffOpts] = useState<{ employees: any[]; advocates: any[] }>({ employees: [], advocates: [] });
  const [assignForm, setAssignForm] = useState({ employee_id: '', finance_id: '', advocate_id: '' });
  const [lenderForm, setLenderForm] = useState({ bank_name: '', account_last4: '', loan_type: 'Personal Loan', balance: '', lender_email: '' });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getCRMClients({ search });
      setClients(res.clients || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    if (canAssign) {
      Promise.all([api.getEmployees().catch(() => ({ employees: [] })), api.getAdvocates().catch(() => ({ advocates: [] }))])
        .then(([eRes, aRes]) => setStaffOpts({ employees: eRes.employees || [], advocates: aRes.advocates || [] }));
    }
  }, []);

  const openManage = async (id: string) => {
    setError('');
    try {
      const res = await api.getCRMClient(id);
      setDetail(res);
      setAssignForm({
        employee_id: res.client.employee_id || '',
        finance_id: res.client.finance_id || '',
        advocate_id: res.client.advocate_id || '',
      });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCRMClient({
        ...form,
        total_debt: form.total_debt ? Number(form.total_debt) : undefined,
        sx_services_fee: form.sx_services_fee ? Number(form.sx_services_fee) : undefined,
      });
      setShowAdd(false);
      setForm({ name: '', phone: '', email: '', city: '', total_debt: '', sx_services_fee: '' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const res = await api.assignCRMClient(detail.client.id, {
      employee_id: assignForm.employee_id || null,
      finance_id: assignForm.finance_id || null,
      advocate_id: assignForm.advocate_id || null,
    });
    setDetail({ ...detail, assignments: res.assignments || [] });
    load();
  };

  const handleAddLender = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const res = await api.addCRMLender(detail.client.id, lenderForm);
    setDetail({ ...detail, lenders: res.lenders || [] });
    setLenderForm({ bank_name: '', account_last4: '', loan_type: 'Personal Loan', balance: '', lender_email: '' });
    load();
  };

  const markMail = async (lenderId: string, type: 'intimation' | 'dnd') => {
    if (!detail) return;
    const ref = window.prompt(`Enter ${type.toUpperCase()} mail reference / subject (optional):`) || 'Sent via CRM';
    const payload = type === 'intimation'
      ? { intimation_status: 'sent', intimation_mail_ref: ref, status: 'intimation_sent' }
      : { dnd_status: 'sent', dnd_mail_ref: ref, status: 'dnd_sent' };
    const res = await api.updateCRMLender(detail.client.id, lenderId, payload);
    setDetail({ ...detail, lenders: res.lenders || [] });
    load();
  };

  const updateLenderStatus = async (lenderId: string, status: string) => {
    if (!detail) return;
    const res = await api.updateCRMLender(detail.client.id, lenderId, { status });
    setDetail({ ...detail, lenders: res.lenders || [] });
    load();
  };

  const removeLender = async (lenderId: string) => {
    if (!detail) return;
    await api.deleteCRMLender(detail.client.id, lenderId);
    setDetail({ ...detail, lenders: detail.lenders.filter((l) => l.id !== lenderId) });
    load();
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="crm-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search clients..."
              className="pl-9 pr-3 py-2 text-xs crm-input"
            />
          </div>
          <button onClick={load} className="px-3 py-2 text-xs font-semibold bg-[#F1F5F9] rounded-lg cursor-pointer">Search</button>
        </div>

        <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
          <Plus className="h-3.5 w-3.5" /> Add Client
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
              <th className="p-3">Client #</th>
              <th className="p-3">Name</th>
              <th className="p-3">Onboarding</th>
              <th className="p-3">Team (Counsellor / Adv / Fin)</th>
              <th className="p-3">Lenders &amp; Intimation/DND</th>
              <th className="p-3">Fees / Pending</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading ? (
              <tr><td colSpan={7} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
            ) : clients.length === 0 ? (
              <tr><td colSpan={7} className="p-6 text-center text-[#94A3B8]">No clients found</td></tr>
            ) : (
              clients.map((c) => (
                <tr key={c.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-mono text-[#64748B] whitespace-nowrap">{c.client_number}</td>
                  <td className="p-3">
                    <p className="font-semibold text-[#1E293B]">{c.name}</p>
                    <p className="text-[11px] text-[#64748B]">{c.phone}</p>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${(c.onboarding_done || 0) >= 36 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                      {c.onboarding_done || 0} / 36
                    </span>
                  </td>
                  <td className="p-3 text-[11px] text-[#475569]">
                    <div>C: {c.employee_name || 'Unassigned'}</div>
                    <div>A: {c.advocate_name || 'Unassigned'} · F: {c.finance_name || 'Unassigned'}</div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span>{c.lender_count || 0} lender(s)</span>
                    {(c.intimation_pending_count || 0) > 0 && (
                      <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-semibold">
                        {c.intimation_pending_count} pending
                      </span>
                    )}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span className="text-emerald-700 font-semibold">₹{Number(c.total_received || 0).toLocaleString('en-IN')}</span>
                    <span className="text-[#94A3B8]"> / </span>
                    <span className="text-amber-700">₹{Number(c.pending_amount || 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={() => openManage(c.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#2563EB] font-semibold cursor-pointer">
                      <Settings2 className="h-3.5 w-3.5" /> Manage
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1E293B]">{detail.client.name} ({detail.client.client_number})</h3>
                <p className="text-xs text-[#64748B]">Onboarding Checklist: {detail.client.onboarding_done || 0} / 36 fields completed</p>
              </div>
              <button onClick={() => setDetail(null)} className="p-1.5 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            {canAssign && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase text-[#64748B]">Team Assignment (with History)</h4>
                <form onSubmit={handleAssign} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <select value={assignForm.employee_id} onChange={(e) => setAssignForm({ ...assignForm, employee_id: e.target.value })} className="px-3 py-2 text-xs crm-input">
                    <option value="">Counsellor (Unassigned)</option>
                    {staffOpts.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  <select value={assignForm.finance_id} onChange={(e) => setAssignForm({ ...assignForm, finance_id: e.target.value })} className="px-3 py-2 text-xs crm-input">
                    <option value="">Finance Person (Unassigned)</option>
                    {staffOpts.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  <select value={assignForm.advocate_id} onChange={(e) => setAssignForm({ ...assignForm, advocate_id: e.target.value })} className="px-3 py-2 text-xs crm-input">
                    <option value="">Advocate (Unassigned)</option>
                    {staffOpts.advocates.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">Save Assignment</button>
                </form>
                {detail.assignments.length > 0 && (
                  <div className="text-[11px] text-[#64748B] space-y-1 max-h-24 overflow-y-auto">
                    {detail.assignments.map((a) => (
                      <div key={a.id}>• {a.role_type}: <strong>{a.assigned_to_name}</strong> (by {a.assigned_by} at {formatIST(a.created_at)})</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase text-[#64748B]">Lender-wise Cases &amp; Intimation / DND Tracker</h4>
              <form onSubmit={handleAddLender} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <input required placeholder="Lender Name *" value={lenderForm.bank_name} onChange={(e) => setLenderForm({ ...lenderForm, bank_name: e.target.value })} className="px-3 py-2 text-xs crm-input" />
                <input maxLength={4} placeholder="A/C Last 4" value={lenderForm.account_last4} onChange={(e) => setLenderForm({ ...lenderForm, account_last4: e.target.value })} className="px-3 py-2 text-xs crm-input" />
                <select value={lenderForm.loan_type} onChange={(e) => setLenderForm({ ...lenderForm, loan_type: e.target.value })} className="px-3 py-2 text-xs crm-input">
                  <option value="Personal Loan">Personal Loan</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Business Loan">Business Loan</option>
                </select>
                <input type="number" placeholder="Outstanding (₹)" value={lenderForm.balance} onChange={(e) => setLenderForm({ ...lenderForm, balance: e.target.value })} className="px-3 py-2 text-xs crm-input" />
                <input type="email" placeholder="Lender Email" value={lenderForm.lender_email} onChange={(e) => setLenderForm({ ...lenderForm, lender_email: e.target.value })} className="px-3 py-2 text-xs crm-input" />
                <button type="submit" className="px-3 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">+ Add Lender</button>
              </form>

              <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[#64748B] text-left border-b border-[#E2E8F0]">
                      <th className="p-2.5">Lender &amp; A/C</th>
                      <th className="p-2.5">Outstanding</th>
                      <th className="p-2.5">Intimation Mail</th>
                      <th className="p-2.5">DND Mail</th>
                      <th className="p-2.5">Case Status</th>
                      <th className="p-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {detail.lenders.length === 0 ? (
                      <tr><td colSpan={6} className="p-4 text-center text-[#94A3B8]">No lenders added yet</td></tr>
                    ) : detail.lenders.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2.5">
                          <div className="font-semibold text-[#1E293B]">{l.bank_name}</div>
                          <div className="text-[11px] text-[#64748B]">{l.loan_type} {l.account_last4 ? `· XXXX${l.account_last4}` : ''}</div>
                        </td>
                        <td className="p-2.5">₹{Number(l.balance || 0).toLocaleString('en-IN')}</td>
                        <td className="p-2.5">
                          {l.intimation_status === 'sent' || l.intimation_status === 'replied' ? (
                            <div className="text-[11px] text-emerald-700 font-semibold">
                              {l.intimation_status} · {l.intimation_sent_by} ({formatIST(l.intimation_sent_at)})
                              {l.intimation_mail_ref && <div className="text-[#64748B] font-normal">Ref: {l.intimation_mail_ref}</div>}
                            </div>
                          ) : (
                            <button onClick={() => markMail(l.id, 'intimation')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 text-amber-800 text-[11px] font-semibold cursor-pointer">
                              <MailCheck className="h-3 w-3" /> Mark Sent
                            </button>
                          )}
                        </td>
                        <td className="p-2.5">
                          {l.dnd_status === 'sent' || l.dnd_status === 'replied' ? (
                            <div className="text-[11px] text-emerald-700 font-semibold">
                              {l.dnd_status} · {l.dnd_sent_by} ({formatIST(l.dnd_sent_at)})
                              {l.dnd_mail_ref && <div className="text-[#64748B] font-normal">Ref: {l.dnd_mail_ref}</div>}
                            </div>
                          ) : (
                            <button onClick={() => markMail(l.id, 'dnd')} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 text-amber-800 text-[11px] font-semibold cursor-pointer">
                              <MailCheck className="h-3 w-3" /> Mark Sent
                            </button>
                          )}
                        </td>
                        <td className="p-2.5">
                          <select value={l.status || 'intimation_pending'} onChange={(e) => updateLenderStatus(l.id, e.target.value)} className="px-2 py-1 text-[11px] crm-input">
                            <option value="intimation_pending">Intimation Pending</option>
                            <option value="intimation_sent">Intimation Sent</option>
                            <option value="dnd_pending">DND Pending</option>
                            <option value="dnd_sent">DND Sent</option>
                            <option value="negotiation">Negotiation</option>
                            <option value="settled">Settled</option>
                            <option value="noc_received">NOC Received</option>
                          </select>
                        </td>
                        <td className="p-2.5 text-right">
                          <button onClick={() => removeLender(l.id)} className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Add Client</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input required placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="Total Debt" value={form.total_debt} onChange={(e) => setForm({ ...form, total_debt: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="SX Services Fee" value={form.sx_services_fee} onChange={(e) => setForm({ ...form, sx_services_fee: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
