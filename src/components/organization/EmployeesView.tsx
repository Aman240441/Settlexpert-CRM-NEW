import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { User, Department } from '../../types';
import { Plus, Search, KeyRound, X } from 'lucide-react';

export const EmployeesView: React.FC = () => {
  const [employees, setEmployees] = useState<User[]>([]);
  const [managers, setManagers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', manager_id: '', department_id: '' });
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [eRes, mRes, dRes] = await Promise.all([
        api.getEmployees({ search }),
        api.getManagers(),
        api.getDepartments(),
      ]);
      setEmployees(eRes.employees || []);
      setManagers(mRes.managers || []);
      setDepartments(dRes.departments || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.createEmployee(form);
      setShowAdd(false);
      setForm({ name: '', email: '', phone: '', password: '', manager_id: '', department_id: '' });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggle = async (id: string) => {
    await api.toggleEmployeeStatus(id);
    load();
  };

  const handleResetPwd = async (id: string) => {
    const pwd = window.prompt('Enter new password for employee:');
    if (!pwd) return;
    await api.resetEmployeePassword(id, pwd);
    alert('Password updated');
  };

  const handleSetTarget = async (emp: User) => {
    const current = emp.monthly_target !== null && emp.monthly_target !== undefined ? String(emp.monthly_target) : '';
    const input = window.prompt(`Monthly target (₹) for ${emp.name} (leave empty to clear):`, current);
    if (input === null) return;
    const val = input.trim() === '' ? null : Number(input);
    if (val !== null && (!Number.isFinite(val) || val < 0)) {
      alert('Enter a valid non-negative number');
      return;
    }
    await api.updateEmployeeTarget(emp.id, val);
    load();
  };

  return (
    <div className="space-y-4">
      <div className="crm-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Search employees..."
              className="pl-9 pr-3 py-2 text-xs crm-input"
            />
          </div>
          <button onClick={load} className="px-3 py-2 text-xs font-semibold bg-[#F1F5F9] rounded-lg cursor-pointer">Search</button>
        </div>
        <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold cursor-pointer">
          <Plus className="h-3.5 w-3.5" /> Add Employee
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{error}</div>}

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
              <th className="p-3">Code</th>
              <th className="p-3">Name</th>
              <th className="p-3">Email / Phone</th>
              <th className="p-3">Department</th>
              <th className="p-3">Manager</th>
              <th className="p-3">Monthly Target</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading ? (
              <tr><td colSpan={8} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
            ) : employees.length === 0 ? (
              <tr><td colSpan={8} className="p-6 text-center text-[#94A3B8]">No employees found</td></tr>
            ) : (
              employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 font-mono text-[#64748B]">{emp.emp_or_mgr_id || '-'}</td>
                  <td className="p-3 font-semibold text-[#1E293B]">{emp.name}</td>
                  <td className="p-3">
                    <div>{emp.email}</div>
                    <div className="text-[#64748B]">{emp.phone || '-'}</div>
                  </td>
                  <td className="p-3">{emp.department_name || '-'}</td>
                  <td className="p-3">{emp.manager_name || '-'}</td>
                  <td className="p-3">
                    <button onClick={() => handleSetTarget(emp)} className="text-left hover:underline cursor-pointer">
                      {emp.monthly_target !== null && emp.monthly_target !== undefined
                        ? <span className="font-semibold text-[#1E293B]">₹{Number(emp.monthly_target).toLocaleString('en-IN')}</span>
                        : <span className="text-[#94A3B8]">Target not set</span>}
                    </button>
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleToggle(emp.id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${
                        emp.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {emp.status}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <button onClick={() => handleResetPwd(emp.id)} className="inline-flex items-center gap-1 text-[#2563EB] hover:underline cursor-pointer">
                      <KeyRound className="h-3.5 w-3.5" /> Reset Pwd
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold">Add Employee</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <input required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <input required type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 text-xs crm-input" />
              <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="">Select Department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select value={form.manager_id} onChange={(e) => setForm({ ...form, manager_id: e.target.value })} className="w-full px-3 py-2 text-xs crm-input">
                <option value="">Select Reporting Manager</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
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
