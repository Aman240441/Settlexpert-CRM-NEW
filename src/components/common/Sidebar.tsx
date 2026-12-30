import React from 'react';
import {
  LayoutDashboard, Users, UserCheck, Building2, Layers, ShieldCheck, KeyRound,
  Scale, CreditCard, CheckCircle2, Wallet, PhoneCall, Upload, Briefcase,
  FileText, ClipboardList, CheckSquare, Calendar, FolderOpen, AlertTriangle,
  BarChart3, History, Settings, ChevronLeft, ChevronRight
} from 'lucide-react';

interface SidebarProps {
  currentSection: string;
  onNavigate: (section: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'reports', label: 'Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'CRM Pipeline',
    items: [
      { id: 'leads', label: 'Leads', icon: PhoneCall },
      { id: 'lead-import-distribution', label: 'Lead Import & Dist.', icon: Upload },
      { id: 'clients', label: 'Clients', icon: Briefcase },
      { id: 'agreements', label: 'Agreements', icon: FileText },
      { id: 'onboarding-form', label: 'Onboarding Form', icon: ClipboardList },
    ],
  },
  {
    label: 'Finance',
    items: [
      { id: 'payments', label: 'All Payments', icon: CreditCard },
      { id: 'verification', label: 'Verification Queue', icon: CheckCircle2 },
      { id: 'collections', label: 'Collections', icon: Wallet },
      { id: 'fee-plans', label: 'Fee Plans', icon: FileText },
    ],
  },
  {
    label: 'Organization',
    items: [
      { id: 'staff-directory', label: 'Staff Directory', icon: Users },
      { id: 'managers', label: 'Managers', icon: UserCheck },
      { id: 'employees', label: 'Employees', icon: Users },
      { id: 'advocates', label: 'Advocates', icon: Scale },
      { id: 'departments', label: 'Departments', icon: Building2 },
      { id: 'teams', label: 'Teams', icon: Layers },
      { id: 'manager-types', label: 'Manager Types', icon: ShieldCheck },
      { id: 'roles-permissions', label: 'Roles & Permissions', icon: KeyRound },
    ],
  },
  {
    label: 'Operations & System',
    items: [
      { id: 'tasks', label: 'Tasks', icon: CheckSquare },
      { id: 'follow-ups', label: 'Follow-Ups', icon: Calendar },
      { id: 'documents', label: 'Documents', icon: FolderOpen },
      { id: 'escalations', label: 'Escalations', icon: AlertTriangle },
      { id: 'audit', label: 'Audit Logs', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentSection,
  onNavigate,
  collapsed,
  onToggleCollapse,
}) => {
  return (
    <aside
      className={`fixed top-0 left-0 h-screen bg-white border-r border-[#E2E8F0] z-30 flex flex-col transition-all duration-300 ${
        collapsed ? 'w-16 sm:w-20' : 'w-64 lg:w-72'
      }`}
    >
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center font-bold text-sm">
              SX
            </div>
            <div>
              <p className="text-sm font-bold text-[#1E293B] leading-tight">SettleXpert</p>
              <p className="text-[10px] text-[#64748B] font-medium">Admin Control Center</p>
            </div>
          </div>
        )}
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer ml-auto"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = currentSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'} py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-[#64748B]'}`} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
};
