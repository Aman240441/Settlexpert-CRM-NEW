import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { ArrowLeft, LogOut, Plus, CheckCircle2, X } from 'lucide-react';

interface AdvocateWorkspaceProps {
  onSwitchToAdmin?: () => void;
}

export const AdvocateWorkspace: React.FC<AdvocateWorkspaceProps> = ({ onSwitchToAdmin }) => {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<'queue' | 'cases'>('queue');
  const [complaints, setComplaints] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [advocates, setAdvocates] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    client_id: '', lender_name: '', type: 'harassment_call', received_date: '',
    description: '', file_url: '', deadline: '', assigned_advocate_id: '',
  });

  const load = async () => {
    try {
      const [qRes, cRes] = await Promise.all([
        api.getComplaints().catch(() => ({ complaints: [] })),
        api.getCRMClients().catch(() => ({ clients: [] })),
      ]);
      setComplaints(qRes.complaints || []);
      setCases(cRes.clients || []);
      setClients(cRes.clients || []);
      if (user?.role === 'admin') {
        api.getAdvocates().then((r) => setAdvocates(r.advocates || [])).catch(() => {});
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.createComplaint(form);
      setShowAdd(false);
      setForm({ client_id: '', lender_name: '', type: 'harassment_call', received_date: '', description: '', file_url: '', deadline: '', assigned_advocate_id: '' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const markReplySent = async (id: string) => {
    await api.updateComplaint(id, { status: 'reply_sent' });
    load();
  };

  const updateStatus = async (id: string, status: string) => {
    await api.updateComplaint(id, { status });
    load();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          {onSwitchToAdmin && (
            <button onClick={onSwitchToAdmin} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer">
              <ArrowLeft className="h-3.5 w-3.5" /> Admin
            </button>
          )}
          <h1 className="text-base font-bold text-[#1E293B]">Advocate Legal Queue</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-[#64748B]">{user?.name}</span>
          <button onClick={logout} className="p-2 rounded-xl hover:bg-red-50 text-[#64748B] hover:text-red-600 cursor-pointer">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button onClick={() => setTab('queue')} className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${tab === 'queue' ? 'bg-[#2563EB] text-white' : 'bg-white border border-[#E2E8F0] text-[#475569]'}`}>
              Complaints &amp; Notices ({complaints.length})
            </button>
            <button onClick={() => setTab('cases')} className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${tab === 'cases' ? 'bg-[#2563EB] text-white' : 'bg-white border border-[#E2E8F0] text-[#475569]'}`}>
              Assigned Clients ({cases.length})
            </button>
          </div>
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Log Complaint / Notice
          </button>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}

        {tab === 'queue' && (
          <div className="crm-card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                  <th className="p-3">Client</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Lender</th>
                  <th className="p-3">Received / Deadline</th>
                  <th className="p-3">Description</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {complaints.length === 0 ? (
                  <tr><td colSpan={7} className="p-6 text-center text-[#94A3B8]">No complaints or notices in queue</td></tr>
                ) : complaints.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC]">
                    <td className="p-3">
                      <div className="font-semibold text-[#1E293B]">{c.client_name}</div>
                      <div className="text-[11px] text-[#64748B]">{c.client_number}</div>
                    </td>
                    <td className="p-3 capitalize">{String(c.type).replace('_', ' ')}</td>
                    <td className="p-3">{c.lender_name || '-'}</td>
                    <td className="p-3 whitespace-nowrap">
                      <div>Rcvd: {c.received_date || '-'}</div>
                      {c.deadline && <div className="text-red-600 font-semibold">Due: {c.deadline}</div>}
                    </td>
                    <td className="p-3 max-w-[220px] truncate" title={c.description || ''}>{c.description || '-'}</td>
                    <td className="p-3">
                      <select value={c.status} onChange={(e) => updateStatus(c.id, e.target.value)} className="px-2 py-1 text-[11px] crm-input">
                        <option value="new">New</option>
                        <option value="in_progress">In Progress</option>
                        <option value="reply_sent">Reply Sent</option>
                        <option value="closed">Closed</option>
                      </select>
                      {c.reply_sent_date && <div className="text-[10px] text-emerald-700 mt-0.5">Sent: {c.reply_sent_date}</div>}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {c.status !== 'reply_sent' && c.status !== 'closed' && (
                        <button onClick={() => markReplySent(c.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold cursor-pointer">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Reply Sent
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'cases' && (
          <div className="crm-card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                  <th className="p-3">Client #</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Total Debt</th>
                  <th className="p-3">Case Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {cases.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">No assigned cases</td></tr>
                ) : cases.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-mono">{c.client_number}</td>
                    <td className="p-3 font-semibold">{c.name}</td>
                    <td className="p-3">{c.phone}</td>
                    <td className="p-3">₹{Number(c.total_debt || 0).toLocaleString('en-IN')}</td>
                    <td className="p-3 capitalize">{c.case_status || c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Log Complaint / Notice</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <select required value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="">Select Client *</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.client_number} — {c.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 text-xs crm-input">
                  <option value="harassment_call">Harassment Call</option>
                  <option value="legal_notice">Legal Notice</option>
                  <option value="demand_notice">Demand Notice</option>
                  <option value="other">Other</option>
                </select>
                <input placeholder="Lender Name" value={form.lender_name} onChange={(e) => setForm({ ...form, lender_name: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" title="Received Date" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} className="px-3 py-2 text-xs crm-input" />
                <input type="date" title="Reply Deadline" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="px-3 py-2 text-xs crm-input" />
              </div>
              {advocates.length > 0 && (
                <select value={form.assigned_advocate_id} onChange={(e) => setForm({ ...form, assigned_advocate_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                  <option value="">Assign Advocate (auto from client if blank)</option>
                  {advocates.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              )}
              <input placeholder="Screenshot / Document URL (optional)" value={form.file_url} onChange={(e) => setForm({ ...form, file_url: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <textarea rows={2} placeholder="Description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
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
