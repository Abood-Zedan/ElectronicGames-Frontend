import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext.js';

export default function ProtectedRoute({ children, roles, excludeRoles = [] }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if ((roles && !roles.some(role => user.roles.includes(role))) || excludeRoles.some(role => user.roles.includes(role))) return <div className="container empty-results" role="alert">You do not have access to this page.</div>;
  return children;
}
