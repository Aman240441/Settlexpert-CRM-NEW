import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { AuditLog } from '../../types';
import { formatIST } from '../../utils/date';
import { Search } from 'lucide-react';

export const AuditLogsView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAuditLogs({ search, limit: 100 });
      setLogs(res.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="crm-card p-4 flex items-center gap-2">
        <div className="relative">
          <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search audit logs..."
            className="pl-9 pr-3 py-2 text-xs crm-input"
          />
        </div>
        <button onClick={load} className="px-3 py-2 text-xs font-semibold bg-[#F1F5F9] rounded-lg cursor-pointer">Search</button>
      </div>

      <div className="crm-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] text-left">
              <th className="p-3">Time</th>
              <th className="p-3">User</th>
              <th className="p-3">Role</th>
              <th className="p-3">Module</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading ? (
              <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">Loading...</td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[#94A3B8]">No audit logs</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id} className="hover:bg-[#F8FAFC]">
                  <td className="p-3 text-[#64748B] whitespace-nowrap">{formatIST(l.created_at)}</td>
                  <td className="p-3 font-semibold text-[#1E293B]">{l.user_name}</td>
                  <td className="p-3 capitalize">{l.role}</td>
                  <td className="p-3">{l.module}</td>
                  <td className="p-3">{l.action}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
