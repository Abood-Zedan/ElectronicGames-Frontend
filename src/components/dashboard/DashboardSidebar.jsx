import { Link } from 'react-router';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import DashboardNavItem from './DashboardNavItem.jsx';

export default function DashboardSidebar({ navigation, role, onNavigate }) {
  return <>
    <Link to={navigation.base} className="dashboard-brand" aria-label="ElectronicGames dashboard" onClick={onNavigate}>
      <span>Electronic<span>Games</span></span><small>STORE ADMINISTRATION</small>
    </Link>
    <p className="dashboard-role"><ShieldCheck size={15} aria-hidden="true" />{role}</p>
    <nav className="dashboard-navigation" aria-label={`${role} dashboard navigation`}>
      {navigation.sections.map(section => <DashboardNavItem key={section.path} base={navigation.base} section={section} onNavigate={onNavigate} />)}
    </nav>
    <Link to="/" className="dashboard-store-link" onClick={onNavigate} lang="ar" dir="rtl">العودة إلى المتجر<ArrowUpRight size={16} aria-hidden="true" /></Link>
  </>;
}
