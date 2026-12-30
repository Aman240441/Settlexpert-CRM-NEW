import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { LogOut, User as UserIcon } from 'lucide-react';

interface HeaderProps {
  currentSection: string;
  onNavigate: (section: string) => void;
  extraActions?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ currentSection, extraActions }) => {
  const { user, logout } = useAuth();

  const title = currentSection
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-20 min-w-0">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold text-[#64748B] truncate">
          {currentSection === 'dashboard' ? 'Dashboard' : `Dashboard / ${title}`}
        </p>
        <h2 className="text-sm sm:text-base font-bold text-[#1E293B] truncate">{title}</h2>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {extraActions}

        <div className="flex items-center gap-2.5 pl-3 border-l border-[#E2E8F0]">
          <div className="h-8 w-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
            <UserIcon className="h-4 w-4" />
          </div>
          <div className="hidden sm:block text-left">
            <p className="text-xs font-semibold text-[#1E293B] leading-tight">{user?.name}</p>
            <p className="text-[10px] text-[#64748B] capitalize">{user?.role}</p>
          </div>
          <button
            onClick={logout}
            className="p-2 rounded-xl hover:bg-red-50 text-[#64748B] hover:text-red-600 transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
