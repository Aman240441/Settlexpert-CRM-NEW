import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { DashboardStats } from '../../types';
import { formatIST } from '../../utils/date';
import {
  Users, UserCheck, Scale, PhoneCall, Briefcase, FileText,
  IndianRupee, Clock, AlertCircle, ArrowRight
} from 'lucide-react';

interface AdminDashboardProps {
  onNavigate: (section: string) => void;
}

const fmtINR = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getDashboardStats()
      .then(setStats)
      .catch((e) => setError(e.message || 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-sm text-[#64748B]">Loading dashboard...</div>;
  }

  if (error || !stats) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
        {error || 'No dashboard data available'}
      </div>
    );
  }

  const countCards = [
    { label: 'Total Leads', value: stats.counts.totalLeads, icon: PhoneCall, nav: 'leads' },
    { label: 'Total Clients', value: stats.counts.totalClients, icon: Briefcase, nav: 'clients' },
    { label: 'Agreements', value: stats.counts.totalAgreements, icon: FileText, nav: 'agreements' },
    { label: 'Active Managers', value: stats.counts.totalManagers, icon: UserCheck, nav: 'managers' },
    { label: 'Active Employees', value: stats.counts.totalEmployees, icon: Users, nav: 'employees' },
    { label: 'Active Advocates', value: stats.counts.totalAdvocates, icon: Scale, nav: 'advocates' },
  ];

  const pipeline = stats.pipeline || {
    newLeads: 0, followUps: 0, agreementSent: 0, feesPending: 0, activeClients: 0, gracePeriod: 0,
    onboardingPending: 0, intimationDndPending: 0, complaintsOpen: 0, noticesPendingReply: 0, deadlinesThisWeek: 0, paymentsOverdue: 0,
  };
  const pipelineStages = [
    { label: 'New Lead', value: pipeline.newLeads, nav: 'leads' },
    { label: 'Follow-up', value: pipeline.followUps, nav: 'follow-ups' },
    { label: 'Agreement Sent', value: pipeline.agreementSent, nav: 'agreements' },
    { label: 'Fees Pending', value: pipeline.feesPending, nav: 'collections' },
    { label: 'Active Client', value: pipeline.activeClients, nav: 'clients' },
    { label: 'Grace Period (6d)', value: pipeline.gracePeriod, nav: 'payments' },
    { label: 'Payments Overdue', value: pipeline.paymentsOverdue ?? 0, nav: 'payments' },
    { label: 'Onboarding Pending', value: pipeline.onboardingPending ?? 0, nav: 'onboarding-form' },
    { label: 'Intimation/DND Pending', value: pipeline.intimationDndPending ?? 0, nav: 'clients' },
    { label: 'Complaints Open', value: pipeline.complaintsOpen ?? 0, nav: 'escalations' },
    { label: 'Notices Pending Reply', value: pipeline.noticesPendingReply ?? 0, nav: 'escalations' },
    { label: 'Deadlines This Week', value: pipeline.deadlinesThisWeek ?? 0, nav: 'escalations' },
  ];

  return (
    <div className="space-y-6 min-w-0">
      <div className="crm-card p-3 sm:p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mb-3">
          Live Business Pipeline
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {pipelineStages.map((s) => (
            <button
              key={s.label}
              onClick={() => onNavigate(s.nav)}
              className="p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#3B82F6] hover:bg-[#EFF6FF]/40 text-left transition-colors cursor-pointer"
            >
              <p className="text-xl font-bold text-[#1E293B]">{s.value}</p>
              <p className="text-[11px] font-medium text-[#64748B] mt-0.5 truncate">{s.label}</p>
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {countCards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              onClick={() => onNavigate(c.nav)}
              className="crm-card p-4 text-left hover:border-[#3B82F6] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2">
                <Icon className="h-4 w-4 text-[#2563EB]" />
                <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
              </div>
              <p className="text-2xl font-bold text-[#1E293B]">{c.value}</p>
              <p className="text-xs text-[#64748B] mt-0.5">{c.label}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="crm-card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-1">
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            <span>Total Received</span>
          </div>
          <p className="text-2xl font-bold text-[#1E293B]">{fmtINR(stats.finance.totalReceived)}</p>
          <p className="text-xs text-[#64748B] mt-1">
            Of {fmtINR(stats.finance.totalFees)} total fees ({fmtINR(stats.finance.totalPending)} pending)
          </p>
        </div>

        <button
          onClick={() => onNavigate('verification')}
          className="crm-card p-5 text-left hover:border-[#3B82F6] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-1">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <span>Pending Verification</span>
          </div>
          <p className="text-2xl font-bold text-[#1E293B]">
            {stats.finance.pendingVerificationCount} ({fmtINR(stats.finance.pendingVerificationAmt)})
          </p>
          <p className="text-xs text-[#2563EB] mt-1 font-medium">Review verification queue →</p>
        </button>

        <div className="crm-card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-1">
            <Clock className="h-4 w-4 text-[#2563EB]" />
            <span>Today&apos;s Operations</span>
          </div>
          <p className="text-sm text-[#334155] mt-2">
            Follow-ups: <strong>{stats.operations.todayFollowups}</strong> · Tasks:{' '}
            <strong>{stats.operations.pendingTasks}</strong> · Pending Agreements:{' '}
            <strong>{stats.operations.pendingAgreements}</strong>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#1E293B]">Manager Overview</h3>
            <button
              onClick={() => onNavigate('managers')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
                  <th className="py-2 pr-3">Manager</th>
                  <th className="py-2 pr-3">Department</th>
                  <th className="py-2 pr-3">Team</th>
                  <th className="py-2 pr-3">Leads</th>
                  <th className="py-2">Clients</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {(stats.managerOverview || []).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#1E293B]">{m.name}</td>
                    <td className="py-2.5 pr-3 text-[#64748B]">{m.department_name || '-'}</td>
                    <td className="py-2.5 pr-3">{m.employee_count}</td>
                    <td className="py-2.5 pr-3">{m.lead_count}</td>
                    <td className="py-2.5">{m.client_count}</td>
                  </tr>
                ))}
                {(!stats.managerOverview || stats.managerOverview.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#94A3B8]">
                      No managers found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="crm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-[#1E293B]">Recent Payments</h3>
            <button
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
                  <th className="py-2 pr-3">Receipt</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {(stats.recentPayments || []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-[#1E293B]">{p.receipt_number}</td>
                    <td className="py-2.5 pr-3">{p.client_name || '-'}</td>
                    <td className="py-2.5 pr-3 font-semibold">{fmtINR(p.amount)}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          p.status === 'verified'
                            ? 'bg-emerald-50 text-emerald-700'
                            : p.status === 'rejected'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {(!stats.recentPayments || stats.recentPayments.length === 0) && (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-[#94A3B8]">
                      No recent payments
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="crm-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-[#1E293B]">Recent Activity (IST)</h3>
          <button
            onClick={() => onNavigate('audit')}
            className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            View Audit Logs
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
                <th className="py-2 pr-3">Time (IST)</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Module</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {(stats.recentActivity || []).map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-3 text-[#64748B] whitespace-nowrap">{formatIST(a.created_at)}</td>
                  <td className="py-2.5 pr-3 font-medium text-[#1E293B]">{a.user_name || '-'}</td>
                  <td className="py-2.5 pr-3">{a.module}</td>
                  <td className="py-2.5">{a.action}</td>
                </tr>
              ))}
              {(!stats.recentActivity || stats.recentActivity.length === 0) && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-[#94A3B8]">
                    No recent activity
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
