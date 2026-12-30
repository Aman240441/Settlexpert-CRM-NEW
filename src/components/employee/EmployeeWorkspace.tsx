import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { LeadsView } from '../crm/LeadsView';
import { EmployeeClientsView } from './EmployeeClientsView';
import { ArrowLeft, LogOut, Target } from 'lucide-react';

interface EmployeeWorkspaceProps {
  onSwitchToAdmin?: () => void;
}

export const EmployeeWorkspace: React.FC<EmployeeWorkspaceProps> = ({ onSwitchToAdmin }) => {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<'followups' | 'leads' | 'clients'>('followups');
  const [target, setTarget] = useState<number | null>(null);

  useEffect(() => {
    api.getMyTarget().then((r) => setTarget(r.monthly_target)).catch(() => setTarget(null));
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          {onSwitchToAdmin && (
            <button onClick={onSwitchToAdmin} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer">
              <ArrowLeft className="h-3.5 w-3.5" /> Admin
            </button>
          )}
          <h1 className="text-sm sm:text-base font-bold text-[#1E293B] truncate">Counsellor CRM Workspace</h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold">
            <Target className="h-3.5 w-3.5" />
            <span>{target !== null && target !== undefined ? `Target: ₹${Number(target).toLocaleString('en-IN')}` : 'Target not set'}</span>
          </div>
          <span className="text-xs font-medium text-[#64748B]">{user?.name}</span>
          <button onClick={logout} className="p-2 rounded-xl hover:bg-red-50 text-[#64748B] hover:text-red-600 cursor-pointer">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'followups', label: "Today's Follow-ups" },
            { id: 'leads', label: 'My Leads' },
            { id: 'clients', label: 'My Clients' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                tab === t.id ? 'bg-[#2563EB] text-white' : 'bg-white border border-[#E2E8F0] text-[#475569]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'followups' && <LeadsView initialFollowup="today" />}
        {tab === 'leads' && <LeadsView />}
        {tab === 'clients' && <EmployeeClientsView />}
      </div>
    </div>
  );
};
