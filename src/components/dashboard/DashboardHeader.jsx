import * as Dialog from '@radix-ui/react-dialog';
import { LogOut, Menu, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../context/AuthContext.js';

export default function DashboardHeader({ title, role, sidebarOpen }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const name = typeof user.name === 'string' && user.name.trim() ? user.name.trim() : 'Signed in';
  return <header className="dashboard-header">
    <div className="dashboard-heading">
      <Dialog.Trigger asChild>
        <button type="button" className="dashboard-mobile-toggle" aria-label="Open dashboard navigation" aria-expanded={sidebarOpen}>
          <Menu size={22} aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <span className="dashboard-page-title">{title}</span>
    </div>
    <div className="dashboard-account">
      <UserRound size={22} aria-hidden="true" />
      <div className="dashboard-account-copy"><span title={name} dir="auto">{name}</span><small>{role}</small></div>
      <button type="button" className="dashboard-logout" onClick={() => { logout(); navigate('/login', { replace: true }); }} aria-label="Log out">
        <LogOut size={18} aria-hidden="true" /><span>Logout</span>
      </button>
    </div>
  </header>;
}
