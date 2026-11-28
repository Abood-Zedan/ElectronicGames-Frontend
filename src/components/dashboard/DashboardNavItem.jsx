import { NavLink } from 'react-router';

export default function DashboardNavItem({ base, section, onNavigate }) {
  const Icon = section.icon;
  return <NavLink to={base + (section.path ? '/' + section.path : '')} end={!section.path}
    className={({ isActive }) => `dashboard-nav-item${isActive ? ' is-active' : ''}`} onClick={onNavigate}>
    <Icon size={19} aria-hidden="true" /><span>{section.label}</span>
  </NavLink>;
}
