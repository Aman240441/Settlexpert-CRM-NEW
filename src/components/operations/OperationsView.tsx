import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { TaskItem } from '../../types';
import { LeadsView } from '../crm/LeadsView';
import { Plus, X, Trash2, ExternalLink } from 'lucide-react';

interface OperationsViewProps {
  initialTab?: 'tasks' | 'follow-ups' | 'documents' | 'escalations';
}

export const OperationsView: React.FC<OperationsViewProps> = ({ initialTab = 'tasks' }) => {
  const [tab, setTab] = useState<'tasks' | 'follow-ups' | 'documents' | 'escalations'>(initialTab);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddTask, setShowAddTask] = useState(false);
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [taskForm, setTaskForm] = useState({ title: '', description: '', priority: 'medium', due_date: '' });
  const [docForm, setDocForm] = useState({ client_id: '', doc_type: 'kyc', title: '', file_url: '' });
  const [docTypeFilter, setDocTypeFilter] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = async () => {
    setLoading(true);
    try {
      if (tab === 'tasks') {
        const res = await api.getTasks();
        setTasks(res.tasks || []);
      } else if (tab === 'documents') {
        const [dRes, cRes] = await Promise.all([
          api.getDocuments({ doc_type: docTypeFilter || undefined }),
          api.getCRMClients(),
        ]);
        setDocs(dRes.documents || []);
        setClients(cRes.clients || []);
      } else if (tab === 'escalations') {
        const res = await api.getComplaints();
        setComplaints(res.complaints || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab !== 'follow-ups') load();
  }, [tab, docTypeFilter]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createTask({ ...taskForm, module: tab });
    setShowAddTask(false);
    setTaskForm({ title: '', description: '', priority: 'medium', due_date: '' });
    load();
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createDocument(docForm);
    setShowAddDoc(false);
    setDocForm({ client_id: '', doc_type: 'kyc', title: '', file_url: '' });
    load();
  };

  const handleDeleteDoc = async (id: string) => {
    await api.deleteDocument(id);
    load();
  };

  const handleStatus = async (id: string, status: string) => {
    await api.updateTaskStatus(id, status);
    load();
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="crm-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(['tasks', 'follow-ups', 'documents', 'escalations'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                tab === t ? 'bg-[#2563EB] text-white' : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {t === 'escalations' ? 'Complaints & Notices' : t}
            </button>
          ))}
        </div>
        {tab === 'tasks' && (
          <button onClick={() => setShowAddTask(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Add Task
          </button>
        )}
        {tab === 'documents' && (
          <div className="flex items-center gap-2">
            <select value={docTypeFilter} onChange={(e) => setDocTypeFilter(e.target.value)} className="px-3 py-2 text-xs crm-input">
              <option value="">All Document Types</option>
              <option value="kyc">KYC</option>
              <option value="agreement">Agreement Copy</option>
              <option value="intimation_dnd">Intimation / DND Mail</option>
              <option value="complaint_proof">Complaint Proof</option>
              <option value="settlement_letter">Settlement Letter</option>
              <option value="noc">NOC</option>
              <option value="other">Other</option>
            </select>
            <button onClick={() => setShowAddDoc(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Upload Document
            </button>
          </div>
        )}
      </div>

      {tab === 'follow-ups' && <LeadsView initialFollowup="today" />}

      {tab === 'documents' && (
        <div className="crm-card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                <th className="p-3">Client</th>
                <th className="p-3">Type</th>
                <th className="p-3">Title</th>
                <th className="p-3">Uploaded By</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading ? (
                <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
              ) : docs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">No documents uploaded</td></tr>
              ) : docs.map((d) => (
                <tr key={d.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-semibold">{d.client_name} ({d.client_number})</td>
                  <td className="p-3 uppercase text-[10px] font-semibold">{String(d.doc_type).replace('_', ' ')}</td>
                  <td className="p-3">{d.title}</td>
                  <td className="p-3">{d.uploaded_by || '-'}</td>
                  <td className="p-3 text-right space-x-2">
                    <a href={d.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-semibold">
                      <ExternalLink className="h-3.5 w-3.5" /> Open
                    </a>
                    <button onClick={() => handleDeleteDoc(d.id)} className="text-red-600 hover:underline cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'escalations' && (
        <div className="crm-card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                <th className="p-3">Client</th>
                <th className="p-3">Type</th>
                <th className="p-3">Lender</th>
                <th className="p-3">Advocate</th>
                <th className="p-3">Deadline</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading ? (
                <tr><td colSpan={6} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
              ) : complaints.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-[#94A3B8]">No complaints or notices</td></tr>
              ) : complaints.map((c) => (
                <tr key={c.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-semibold">{c.client_name} ({c.client_number})</td>
                  <td className="p-3 capitalize">{String(c.type).replace('_', ' ')}</td>
                  <td className="p-3">{c.lender_name || '-'}</td>
                  <td className="p-3">{c.advocate_name || 'Unassigned'}</td>
                  <td className="p-3">{c.deadline || '-'}</td>
                  <td className="p-3 capitalize font-semibold">{String(c.status).replace('_', ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tasks' && (
        <div className="crm-card overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
                <th className="p-3">Title</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Due Date</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading ? (
                <tr><td colSpan={4} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
              ) : tasks.length === 0 ? (
                <tr><td colSpan={4} className="p-6 text-center text-[#94A3B8]">No tasks queued</td></tr>
              ) : tasks.map((t) => (
                <tr key={t.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-semibold">{t.title}</td>
                  <td className="p-3 capitalize">{t.priority}</td>
                  <td className="p-3">{t.due_date || '-'}</td>
                  <td className="p-3">
                    <select value={t.status} onChange={(e) => handleStatus(t.id, e.target.value)} className="px-2 py-1 text-[11px] crm-input">
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAddTask && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Add Task</h3>
              <button onClick={() => setShowAddTask(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <input required placeholder="Task Title" value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <textarea placeholder="Description" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <input type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddTask(false)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddDoc && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Upload Document</h3>
              <button onClick={() => setShowAddDoc(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreateDoc} className="space-y-3">
              <select required value={docForm.client_id} onChange={(e) => setDocForm({ ...docForm, client_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="">Select Client *</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.client_number} — {c.name}</option>)}
              </select>
              <select value={docForm.doc_type} onChange={(e) => setDocForm({ ...docForm, doc_type: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="kyc">KYC</option>
                <option value="agreement">Agreement Copy</option>
                <option value="intimation_dnd">Intimation / DND Mail</option>
                <option value="complaint_proof">Complaint Proof</option>
                <option value="settlement_letter">Settlement Letter</option>
                <option value="noc">NOC</option>
                <option value="other">Other</option>
              </select>
              <input required placeholder="Document Title *" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input required placeholder="File / Drive URL *" value={docForm.file_url} onChange={(e) => setDocForm({ ...docForm, file_url: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddDoc(false)} className="px-3 py-2 text-xs rounded-xl border border-[#E2E8F0] cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs rounded-xl bg-[#2563EB] text-white font-semibold cursor-pointer">Save Document</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
