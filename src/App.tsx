import React, { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import { LoginView } from './components/auth/LoginView';
import { Header } from './components/common/Header';
import { Sidebar } from './components/common/Sidebar';
import { AdminDashboard } from './components/dashboard/AdminDashboard';
import { ManagersView } from './components/organization/ManagersView';
import { EmployeesView } from './components/organization/EmployeesView';
import { DepartmentsView } from './components/organization/DepartmentsView';
import { TeamsView } from './components/organization/TeamsView';
import { ManagerTypesView } from './components/organization/ManagerTypesView';
import { RolesPermissionsView } from './components/organization/RolesPermissionsView';
import { AdvocatesView } from './components/advocates/AdvocatesView';
import { FeePlansView } from './components/finance/FeePlansView';
import { PaymentsView } from './components/finance/PaymentsView';
import { LeadsView } from './components/crm/LeadsView';
import { ClientsView } from './components/crm/ClientsView';
import { AgreementsView } from './components/crm/AgreementsView';
import { ClientOnboardingMainView } from './components/crm/ClientOnboardingMainView';
import { OperationsView } from './components/operations/OperationsView';
import { ReportsView } from './components/reports/ReportsView';
import { AuditLogsView } from './components/audit/AuditLogsView';
import { AdminSettingsView } from './components/settings/AdminSettingsView';
import { StaffDirectory } from './components/staff/StaffDirectory';
import { LeadImportDistributionView } from './components/leads/LeadImportDistributionView';
import { EmployeeWorkspace } from './components/employee/EmployeeWorkspace';
import { EmployeeClientsView } from './components/employee/EmployeeClientsView';
import { ManagerWorkspace } from './components/manager/ManagerWorkspace';
import { AdvocateWorkspace } from './components/advocate/AdvocateWorkspace';
import { Briefcase, Shield, Layers, Scale } from 'lucide-react';

const getSectionFromPath = (): string => {
  if (typeof window === 'undefined') return 'dashboard';
  const parts = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (parts[0] === 'dashboard' && parts[1]) return parts[1];
  return 'dashboard';
};

export const App: React.FC = () => {
  const { user, loading } = useAuth();
  const [currentSection, setCurrentSection] = useState<string>(getSectionFromPath);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [viewMode, setViewMode] = useState<'admin' | 'manager' | 'employee' | 'advocate'>('admin');

  const navigateSection = (sec: string) => {
    setCurrentSection(sec);
    const targetPath = sec === 'dashboard' ? '/dashboard' : `/dashboard/${sec}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ section: sec }, '', targetPath);
    }
  };

  useEffect(() => {
    const onPop = () => setCurrentSection(getSectionFromPath());
    const onResize = () => {
      if (window.innerWidth < 1024) setSidebarCollapsed(true);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#3B82F6] border-t-transparent" />
          <p className="text-xs font-semibold text-[#64748B] tracking-wider uppercase">
            Initializing SettleXpert...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  // Advocates land directly in the Advocate CRM Workspace
  if (user.role === 'advocate' || (user.role === 'admin' && viewMode === 'advocate')) {
    return (
      <AdvocateWorkspace
        onSwitchToAdmin={user.role === 'admin' ? () => setViewMode('admin') : undefined}
      />
    );
  }

  // Managers land directly in the Manager Work Center
  if (user.role === 'manager' || (user.role === 'admin' && viewMode === 'manager')) {
    return (
      <ManagerWorkspace
        onSwitchToAdmin={user.role === 'admin' ? () => setViewMode('admin') : undefined}
      />
    );
  }

  // Employees land directly in the Employee CRM Workspace
  if (user.role === 'employee' || (user.role === 'admin' && viewMode === 'employee')) {
    return (
      <EmployeeWorkspace
        onSwitchToAdmin={user.role === 'admin' ? () => setViewMode('admin') : undefined}
      />
    );
  }

  const handleOpenCRMFromStaff = (role: string, staff: any) => {
    if (role === 'advocate') {
      setViewMode('advocate');
    } else if (role === 'manager') {
      setViewMode('manager');
    } else {
      setViewMode('employee');
    }
  };

  const renderSection = () => {
    switch (currentSection) {
      case 'dashboard':
        return <AdminDashboard onNavigate={navigateSection} />;
      case 'staff-directory':
      case 'staff':
        return <StaffDirectory onOpenCRM={handleOpenCRMFromStaff} />;
      case 'managers':
        return <ManagersView />;
      case 'employees':
        return <EmployeesView />;
      case 'departments':
        return <DepartmentsView />;
      case 'teams':
        return <TeamsView />;
      case 'manager-types':
        return <ManagerTypesView />;
      case 'roles-permissions':
        return <RolesPermissionsView />;
      case 'advocates':
      case 'advocate-assignments':
        return <AdvocatesView />;
      case 'fee-plans':
        return <FeePlansView />;
      case 'payments':
        return <PaymentsView initialTab="all" />;
      case 'verification':
        return <PaymentsView initialTab="verification" />;
      case 'collections':
      case 'client-fees':
        return <PaymentsView initialTab="collections" />;
      case 'leads':
        return <LeadsView onNavigateToImport={() => navigateSection('lead-import-distribution')} />;
      case 'lead-import-distribution':
      case 'lead-import':
        return <LeadImportDistributionView onNavigateToLeads={() => navigateSection('leads')} />;
      case 'clients':
        return <EmployeeClientsView />;
      case 'agreements':
        return <AgreementsView />;
      case 'onboarding-form':
      case 'onboarding-forms':
        return <ClientOnboardingMainView userRole="admin" />;
      case 'tasks':
        return <OperationsView initialTab="tasks" />;
      case 'follow-ups':
        return <OperationsView initialTab="follow-ups" />;
      case 'documents':
        return <OperationsView initialTab="documents" />;
      case 'escalations':
        return <OperationsView initialTab="escalations" />;
      case 'reports':
        return <ReportsView />;
      case 'audit':
        return <AuditLogsView />;
      case 'settings':
        return <AdminSettingsView />;
      default:
        return <AdminDashboard onNavigate={navigateSection} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#334155] flex font-sans antialiased">
      {/* Sidebar */}
      <Sidebar
        currentSection={currentSection}
        onNavigate={navigateSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ${sidebarCollapsed ? 'pl-16 sm:pl-20' : 'pl-64 lg:pl-72'
          }`}
      >
        <Header
          currentSection={currentSection}
          onNavigate={navigateSection}
          extraActions={
            user.role === 'admin' ? (
              <div className="flex items-center space-x-1 sm:space-x-2 mr-1 sm:mr-2">
                <button
                  onClick={() => setViewMode('advocate')}
                  className="inline-flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] hover:text-[#2563EB] text-xs font-semibold transition-all shadow-xs cursor-pointer"
                  title="Preview Advocate Legal CRM"
                >
                  <Scale className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span className="hidden md:inline">Advocate CRM</span>
                </button>
                <button
                  onClick={() => setViewMode('manager')}
                  className="inline-flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] hover:text-[#2563EB] text-xs font-semibold transition-all shadow-xs cursor-pointer"
                  title="Preview Manager Work Center"
                >
                  <Layers className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span className="hidden md:inline">Manager Panel</span>
                </button>
                <button
                  onClick={() => setViewMode('employee')}
                  className="inline-flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] hover:text-[#2563EB] text-xs font-semibold transition-all shadow-xs cursor-pointer"
                  title="Preview Employee CRM"
                >
                  <Briefcase className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span className="hidden md:inline">Employee CRM</span>
                </button>
              </div>
            ) : null
          }
        />

        <main className="flex-1 min-w-0 p-3 sm:p-6 md:p-8 max-w-7xl w-full mx-auto">
          {renderSection()}
        </main>
      </div>
    </div>
  );
};
