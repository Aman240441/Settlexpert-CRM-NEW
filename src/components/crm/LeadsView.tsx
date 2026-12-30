import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Lead, User } from '../../types';
import { formatIST } from '../../utils/date';
import { Plus, Search, Upload, ArrowRightCircle, X, Phone, MessageCircle, CalendarClock } from 'lucide-react';

interface LeadsViewProps {
  onNavigateToImport?: () => void;
  initialFollowup?: '' | 'today' | 'overdue';
}

const STAGES = [
  { id: 'new', label: 'New' },
  { id: 'follow_up', label: 'Follow-up' },
  { id: 'agreement_sent', label: 'Agreement Sent' },
  { id: 'fees_waiting', label: 'Fees Waiting' },
  { id: 'fees_paid', label: 'Fees Paid' },
  { id: 'converted', label: 'Client' },
  { id: 'dropped', label: 'Dropped' },
];

const EMPTY_LEAD = {
  name: '',
  phone: '',
  whatsapp: '',
  email: '',
  city: '',
  source: '',
  bank_name: '',
  loan_amount: '',
  monthly_emi: '',
  missed_emis: '',
  monthly_income: '',
  salary_date: '',
  employment_type: '',
  priority: '',
  last_remark: '',
  next_follow_up_at: '',
};

export const LeadsView: React.FC<LeadsViewProps> = ({ onNavigateToImport, initialFollowup = '' }) => {
  const { user } = useAuth();
  const isEmployee = user?.role === 'employee';
  const [leads, setLeads] = useState<Lead[]>([]);
  const [counsellors, setCounsellors] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [counsellorFilter, setCounsellorFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [followupFilter, setFollowupFilter] = useState<string>(initialFollowup);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_LEAD);
  const [dupWarning, setDupWarning] = useState('');
  const [error, setError] = useState('');

  const [fuLead, setFuLead] = useState<Lead | null>(null);
  const [fuHistory, setFuHistory] = useState<any[]>([]);
  const [fuForm, setFuForm] = useState({ call_status: 'Connected', final_status: '', remark: '', next_follow_up_at: '' });
  const [fuSaving, setFuSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getCRMLeads({
        search: search || undefined,
        status: statusFilter || undefined,
        source: sourceFilter || undefined,
        counsellor: !isEmployee && counsellorFilter ? counsellorFilter : undefined,
        city: cityFilter || undefined,
        followup: followupFilter || undefined,
      });
      setLeads(res.leads || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter, sourceFilter, counsellorFilter, followupFilter]);

  useEffect(() => {
    if (!isEmployee) {
      api.getEmployees().then((r) => setCounsellors(r.employees || [])).catch(() => {});
    }
  }, [isEmployee]);

  const checkDup = async (phone: string) => {
    if (phone.replace(/\D/g, '').length < 7) {
      setDupWarning('');
      return;
    }
    try {
      const res = await api.checkLeadDuplicate(phone);
      if (res.duplicate && res.lead) {
        setDupWarning(`Duplicate phone: ${res.lead.lead_number} already exists (Owner: ${res.lead.owner_name})`);
      } else {
        setDupWarning('');
      }
    } catch {
      setDupWarning('');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.createCRMLead(form);
      setShowAdd(false);
      setForm(EMPTY_LEAD);
      setDupWarning('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (leadId: string, status: string) => {
    setError('');
    try {
      await api.updateLeadStatus(leadId, status);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleConvert = async (id: string) => {
    setError('');
    try {
      await api.convertCRMLead(id);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openFollowUp = async (lead: Lead) => {
    setFuLead(lead);
    setFuForm({ call_status: 'Connected', final_status: lead.status === 'new' ? 'follow_up' : lead.status, remark: '', next_follow_up_at: '' });
    try {
      const res = await api.getLeadFollowUps(lead.id);
      setFuHistory(res.followUps || []);
    } catch {
      setFuHistory([]);
    }
  };

  const submitFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuLead) return;
    setFuSaving(true);
    try {
      await api.addLeadFollowUp(fuLead.id, fuForm);
      setFuLead(null);
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setFuSaving(false);
    }
  };

  const waLink = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    const num = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${num}`;
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="crm-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && load()}
                placeholder="Search name or phone..."
                className="pl-9 pr-3 py-2 text-xs crm-input"
              />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-xs crm-input">
              <option value="">All Stages</option>
              {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <select value={followupFilter} onChange={(e) => setFollowupFilter(e.target.value)} className="px-3 py-2 text-xs crm-input">
              <option value="">All Calls</option>
              <option value="today">Today&apos;s Call List</option>
              <option value="overdue">Overdue Only</option>
            </select>
            <input value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} placeholder="Source..." className="px-3 py-2 text-xs crm-input w-28" />
            <input value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="City..." className="px-3 py-2 text-xs crm-input w-28" />
            {!isEmployee && (
              <select value={counsellorFilter} onChange={(e) => setCounsellorFilter(e.target.value)} className="px-3 py-2 text-xs crm-input">
                <option value="">All Counsellors</option>
                {counsellors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <button onClick={load} className="px-3 py-2 text-xs font-semibold bg-[#F1F5F9] rounded-lg cursor-pointer">Filter</button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isEmployee && onNavigateToImport && (
              <button onClick={onNavigateToImport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold hover:bg-[#F8FAFC] whitespace-nowrap cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#2563EB]" /> Import Leads
              </button>
            )}
            <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold whitespace-nowrap cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add Lead
            </button>
          </div>
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>}

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
              <th className="p-3">Lead #</th>
              <th className="p-3">Name &amp; City</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Lender / Loan</th>
              <th className="p-3">Next Follow-up</th>
              <th className="p-3">Last Remark</th>
              <th className="p-3">Stage</th>
              <th className="p-3 text-right">Quick Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading ? (
              <tr><td colSpan={8} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
            ) : leads.length === 0 ? (
              <tr><td colSpan={8} className="p-6 text-center text-[#94A3B8]">No leads found</td></tr>
            ) : (
              leads.map((l) => (
                <tr key={l.id} className={l.is_overdue ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-[#F8FAFC]'}>
                  <td className="p-3 font-mono text-[#64748B] whitespace-nowrap">
                    {l.lead_number}
                    {l.priority && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold">{l.priority}</span>}
                  </td>
                  <td className="p-3">
                    <p className="font-semibold text-[#1E293B]">{l.name}</p>
                    <p className="text-[11px] text-[#64748B]">{l.city || '-'}{l.source ? ` · ${l.source}` : ''}</p>
                  </td>
                  <td className="p-3 whitespace-nowrap">{l.phone}</td>
                  <td className="p-3">
                    <p>{l.bank_name || '-'}</p>
                    <p className="text-[11px] text-[#64748B]">{l.loan_amount ? `₹${Number(l.loan_amount).toLocaleString('en-IN')}` : '-'}</p>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {l.next_follow_up_at ? (
                      <span className={l.is_overdue ? 'text-red-700 font-bold' : 'text-[#334155]'}>
                        {l.is_overdue ? 'OVERDUE · ' : ''}{l.next_follow_up_at.replace('T', ' ')}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="p-3 max-w-[180px] truncate" title={l.last_remark || ''}>{l.last_remark || '-'}</td>
                  <td className="p-3">
                    <select
                      value={l.status}
                      disabled={l.status === 'converted'}
                      onChange={(e) => handleStatusChange(l.id, e.target.value)}
                      className="px-2 py-1 text-[11px] crm-input"
                    >
                      {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <a href={`tel:${l.phone}`} title="Call" className="p-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#1E293B]">
                        <Phone className="h-3.5 w-3.5" />
                      </a>
                      <a href={waLink(l.whatsapp || l.phone)} target="_blank" rel="noreferrer" title="WhatsApp" className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700">
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                      <button onClick={() => openFollowUp(l)} title="Remark / Follow-up" className="p-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100 text-[#2563EB] cursor-pointer">
                        <CalendarClock className="h-3.5 w-3.5" />
                      </button>
                      {l.status !== 'converted' && (
                        <button
                          onClick={() => handleConvert(l.id)}
                          title={l.fees_paid === 1 || l.status === 'fees_paid' ? 'Move to Client' : 'Fees must be paid first'}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <ArrowRightCircle className="h-3 w-3" /> Client
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
          {leads.length === 0 ? 'Showing 0 to 0 of 0 entries' : `Showing 1 to ${leads.length} of ${leads.length} entries`}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Add Lead</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            {dupWarning && <div className="mb-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">{dupWarning}</div>}
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input required placeholder="Phone *" value={form.phone} onChange={(e) => { setForm({ ...form, phone: e.target.value }); checkDup(e.target.value); }} className="px-3 py-2 text-xs crm-input" />
              <input placeholder="WhatsApp Number" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="px-3 py-2 text-xs crm-input">
                <option value="">Lead Source</option>
                <option value="Website">Website</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Call">Call</option>
                <option value="Referral">Referral</option>
                <option value="Import">Import</option>
              </select>
              <input placeholder="Lender(s)" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="Loan Amount (₹)" value={form.loan_amount} onChange={(e) => setForm({ ...form, loan_amount: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="Monthly EMI (₹)" value={form.monthly_emi} onChange={(e) => setForm({ ...form, monthly_emi: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="Missed EMIs / DPD" value={form.missed_emis} onChange={(e) => setForm({ ...form, missed_emis: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input type="number" placeholder="Monthly Income (₹)" value={form.monthly_income} onChange={(e) => setForm({ ...form, monthly_income: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input placeholder="Salary Date" value={form.salary_date} onChange={(e) => setForm({ ...form, salary_date: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <select value={form.employment_type} onChange={(e) => setForm({ ...form, employment_type: e.target.value })} className="px-3 py-2 text-xs crm-input">
                <option value="">Employment Type</option>
                <option value="Salaried">Salaried</option>
                <option value="Self-Employed">Self-Employed</option>
                <option value="Business">Business</option>
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="px-3 py-2 text-xs crm-input">
                <option value="">Priority</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
              <input type="datetime-local" value={form.next_follow_up_at} onChange={(e) => setForm({ ...form, next_follow_up_at: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <input placeholder="Initial Remark" value={form.last_remark} onChange={(e) => setForm({ ...form, last_remark: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">Create Lead</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {fuLead && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Follow-up: {fuLead.name} ({fuLead.lead_number})</h3>
              <button onClick={() => setFuLead(null)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={submitFollowUp} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select value={fuForm.call_status} onChange={(e) => setFuForm({ ...fuForm, call_status: e.target.value })} className="px-3 py-2 text-xs crm-input">
                  <option value="Connected">Connected</option>
                  <option value="Not Reachable">Not Reachable</option>
                  <option value="Busy">Busy</option>
                  <option value="Callback">Callback</option>
                </select>
                <select value={fuForm.final_status} onChange={(e) => setFuForm({ ...fuForm, final_status: e.target.value })} className="px-3 py-2 text-xs crm-input">
                  {STAGES.filter((s) => s.id !== 'converted').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
              <input type="datetime-local" value={fuForm.next_follow_up_at} onChange={(e) => setFuForm({ ...fuForm, next_follow_up_at: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <textarea required rows={2} placeholder="Remark (saved in history, never overwritten)..." value={fuForm.remark} onChange={(e) => setFuForm({ ...fuForm, remark: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setFuLead(null)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Close</button>
                <button type="submit" disabled={fuSaving} className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">
                  {fuSaving ? 'Saving...' : 'Save Follow-up'}
                </button>
              </div>
            </form>

            <div className="border-t border-[#E2E8F0] pt-3">
              <p className="text-[11px] font-bold uppercase text-[#64748B] mb-2">Remark History</p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {fuHistory.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No remarks yet</p>
                ) : (
                  fuHistory.map((h) => (
                    <div key={h.id} className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                      <div className="flex justify-between text-[11px] text-[#64748B]">
                        <span className="font-semibold text-[#1E293B]">{h.user_name || 'Staff'} · {h.call_status}</span>
                        <span>{formatIST(h.created_at)}</span>
                      </div>
                      {h.remark && <p className="mt-1 text-[#334155]">{h.remark}</p>}
                      {h.next_follow_up_date && <p className="mt-0.5 text-[10px] text-[#2563EB]">Next: {h.next_follow_up_date.replace('T', ' ')}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
